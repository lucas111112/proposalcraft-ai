import OpenAI from "openai";
import { NextResponse } from "next/server";
import { z } from "zod";

import { buildFallbackProposal } from "@/lib/fallbackProposal";
import { checkRateLimit, getClientIp, resetRateLimitStateForTests } from "@/lib/rateLimit";
import { proposalSchema } from "@/types/proposal";

const inputSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  businessType: z.string().trim().min(2).max(120),
  targetMarket: z.string().trim().min(2).max(200),
  leadMessage: z.string().trim().min(15).max(5000),
  budgetContext: z.string().trim().min(2).max(200),
  desiredOutcome: z.string().trim().min(8).max(500),
  tone: z.enum(["consultative", "direct", "premium"]),
  model: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-zA-Z0-9._:-]+$/)
    .optional(),
});

const MAX_REQUEST_BYTES = 20_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;

function parseAllowedModels() {
  const configured = process.env.OPENAI_ALLOWED_MODELS;
  if (!configured) return null;

  const models = configured
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return models.length > 0 ? new Set(models) : null;
}

function resolveModel(requestedModel?: string) {
  const defaultModel = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
  const model = requestedModel?.trim() || defaultModel;
  const allowedModels = parseAllowedModels();

  if (!allowedModels) return { ok: true as const, model };

  if (!allowedModels.has(model)) {
    return {
      ok: false as const,
      error: "Requested model is not allowed",
      allowedModels: [...allowedModels],
    };
  }

  return { ok: true as const, model };
}

function withRateHeaders(response: NextResponse, rate: { limit: number; remaining: number; retryAfterSeconds: number }) {
  response.headers.set("X-RateLimit-Limit", String(rate.limit));
  response.headers.set("X-RateLimit-Remaining", String(rate.remaining));

  if (rate.retryAfterSeconds > 0) {
    response.headers.set("Retry-After", String(rate.retryAfterSeconds));
  }

  return response;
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
    const rate = await checkRateLimit(ip, {
      windowMs: RATE_LIMIT_WINDOW_MS,
      limit: RATE_LIMIT_MAX_REQUESTS,
      prefix: "proposalcraft:generate",
    });

    if (!rate.allowed) {
      return withRateHeaders(
        NextResponse.json(
          {
            error: "Too many requests. Please try again shortly.",
          },
          { status: 429 },
        ),
        rate,
      );
    }

    let rawBody = "";

    try {
      rawBody = await request.text();
    } catch {
      return withRateHeaders(
        NextResponse.json(
          {
            error: "Invalid JSON body",
          },
          { status: 400 },
        ),
        rate,
      );
    }

    const actualBodyBytes = new TextEncoder().encode(rawBody).length;
    if (actualBodyBytes > MAX_REQUEST_BYTES) {
      return withRateHeaders(
        NextResponse.json(
          {
            error: "Request body is too large",
            maxBytes: MAX_REQUEST_BYTES,
          },
          { status: 413 },
        ),
        rate,
      );
    }

    let body: unknown;

    try {
      body = JSON.parse(rawBody);
    } catch {
      return withRateHeaders(
        NextResponse.json(
          {
            error: "Invalid JSON body",
          },
          { status: 400 },
        ),
        rate,
      );
    }

    const input = inputSchema.parse(body);
    const resolvedModel = resolveModel(input.model);

    if (!resolvedModel.ok) {
      return withRateHeaders(
        NextResponse.json(
          {
            error: resolvedModel.error,
            allowedModels: resolvedModel.allowedModels,
          },
          { status: 400 },
        ),
        rate,
      );
    }

    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey) {
      return withRateHeaders(
        NextResponse.json({
          data: buildFallbackProposal(input),
          source: "fallback",
          note: "OPENAI_API_KEY is missing, so fallback mode was used.",
        }),
        rate,
      );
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
      model: resolvedModel.model,
      temperature: 0.5,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    });

    const content = completion.choices[0]?.message?.content;

    if (!content) {
      return withRateHeaders(
        NextResponse.json({
          data: buildFallbackProposal(input),
          source: "fallback",
          note: "Model returned empty output, so fallback mode was used.",
        }),
        rate,
      );
    }

    let parsedJson: unknown;

    try {
      parsedJson = JSON.parse(content);
    } catch {
      return withRateHeaders(
        NextResponse.json({
          data: buildFallbackProposal(input),
          source: "fallback",
          note: "Model output was not valid JSON, so fallback mode was used.",
        }),
        rate,
      );
    }

    const parsed = proposalSchema.safeParse(parsedJson);

    if (!parsed.success) {
      return withRateHeaders(
        NextResponse.json({
          data: buildFallbackProposal(input),
          source: "fallback",
          note: "Model JSON did not match schema, so fallback mode was used.",
        }),
        rate,
      );
    }

    return withRateHeaders(
      NextResponse.json({
        data: parsed.data,
        source: "openai",
        model: resolvedModel.model,
      }),
      rate,
    );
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
    resetRateLimitStateForTests();
  },
};
