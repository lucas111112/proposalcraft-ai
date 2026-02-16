import OpenAI from "openai";
import { NextResponse } from "next/server";
import { z } from "zod";

import { buildFallbackProposal } from "@/lib/fallbackProposal";
import { proposalSchema } from "@/types/proposal";

const inputSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  businessType: z.string().trim().min(2).max(120),
  targetMarket: z.string().trim().min(2).max(200),
  leadMessage: z.string().trim().min(15).max(5000),
  budgetContext: z.string().trim().min(2).max(200),
  desiredOutcome: z.string().trim().min(8).max(500),
  tone: z.enum(["consultative", "direct", "premium"]),
});

const MAX_REQUEST_BYTES = 20_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const RATE_LIMIT_STORE_CAP = 5_000;

type RateBucket = {
  count: number;
  resetAt: number;
};

const rateLimitStore = new Map<string, RateBucket>();

function pruneRateLimitStore(now: number) {
  if (rateLimitStore.size <= RATE_LIMIT_STORE_CAP) return;

  for (const [key, bucket] of rateLimitStore.entries()) {
    if (bucket.resetAt <= now) rateLimitStore.delete(key);
  }

  while (rateLimitStore.size > RATE_LIMIT_STORE_CAP) {
    const oldestKey = rateLimitStore.keys().next().value;
    if (!oldestKey) break;
    rateLimitStore.delete(oldestKey);
  }
}

function checkRateLimit(key: string, now = Date.now()) {
  pruneRateLimitStore(now);

  const existing = rateLimitStore.get(key);

  if (!existing || existing.resetAt <= now) {
    rateLimitStore.set(key, {
      count: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS,
    });

    return {
      allowed: true,
      retryAfterSeconds: 0,
    };
  }

  if (existing.count >= RATE_LIMIT_MAX_REQUESTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;

  return {
    allowed: true,
    retryAfterSeconds: 0,
  };
}

function getClientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "unknown";
}

export async function POST(request: Request) {
  try {
    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const contentLength = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
        return NextResponse.json(
          {
            error: "Request body is too large",
            maxBytes: MAX_REQUEST_BYTES,
          },
          { status: 413 },
        );
      }
    }

    const ip = getClientIp(request);
    const rateLimit = checkRateLimit(ip);

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error: "Too many requests. Please try again shortly.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimit.retryAfterSeconds),
          },
        },
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          error: "Invalid JSON body",
        },
        { status: 400 },
      );
    }

    const input = inputSchema.parse(body);

    const apiKey = process.env.OPENAI_API_KEY;
    const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

    if (!apiKey) {
      return NextResponse.json({
        data: buildFallbackProposal(input),
        source: "fallback",
        note: "OPENAI_API_KEY is missing, so fallback mode was used.",
      });
    }

    const client = new OpenAI({ apiKey });

    const systemPrompt = `You are an expert B2B sales strategist for freelancers and agencies.
Return only valid JSON with this exact shape:
{
  "businessSummary": string,
  "leadSummary": string,
  "qualificationScore": number (0-100),
  "discoveredNeeds": string[],
  "offerOptions": [{"name": string, "price": string, "timeline": string, "deliverables": string[]}],
  "responseEmailDraft": string,
  "statementOfWork": string[],
  "risks": string[],
  "nextActions": string[],
  "followUpPlan": string[]
}
Keep it concise, practical, and commercially realistic.`;

    const userPrompt = `Create a proposal strategy for this business and lead.

Business Name: ${input.businessName}
Business Type: ${input.businessType}
Target Market: ${input.targetMarket}
Desired Outcome: ${input.desiredOutcome}
Budget Context: ${input.budgetContext}
Tone: ${input.tone}

Lead Message:
${input.leadMessage}`;

    const completion = await client.chat.completions.create({
      model,
      temperature: 0.5,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    });

    const content = completion.choices[0]?.message?.content;

    if (!content) {
      return NextResponse.json({
        data: buildFallbackProposal(input),
        source: "fallback",
        note: "Model returned empty output, so fallback mode was used.",
      });
    }

    let parsedJson: unknown;

    try {
      parsedJson = JSON.parse(content);
    } catch {
      return NextResponse.json({
        data: buildFallbackProposal(input),
        source: "fallback",
        note: "Model output was not valid JSON, so fallback mode was used.",
      });
    }

    const parsed = proposalSchema.safeParse(parsedJson);

    if (!parsed.success) {
      return NextResponse.json({
        data: buildFallbackProposal(input),
        source: "fallback",
        note: "Model JSON did not match schema, so fallback mode was used.",
      });
    }

    return NextResponse.json({
      data: parsed.data,
      source: "openai",
      model,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          error: "Invalid input",
          issues: error.issues,
        },
        { status: 400 },
      );
    }

    console.error("generate-proposal failed", error);

    return NextResponse.json(
      {
        error: "Failed to generate proposal",
      },
      { status: 500 },
    );
  }
}

export const __testUtils = {
  clearRateLimitStore() {
    rateLimitStore.clear();
  },
};
