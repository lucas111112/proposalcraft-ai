import OpenAI from "openai";
import { NextResponse } from "next/server";
import { z } from "zod";

import { buildFallbackProposal } from "@/lib/fallbackProposal";
import { proposalSchema } from "@/types/proposal";

const inputSchema = z.object({
  businessName: z.string().min(2),
  businessType: z.string().min(2),
  targetMarket: z.string().min(2),
  leadMessage: z.string().min(15),
  budgetContext: z.string().min(2),
  desiredOutcome: z.string().min(8),
  tone: z.enum(["consultative", "direct", "premium"]),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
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

    const parsed = proposalSchema.safeParse(JSON.parse(content));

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

    return NextResponse.json(
      {
        error: "Failed to generate proposal",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}
