import OpenAI from "openai";
import { NextResponse } from "next/server";

import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

const CACHE_TTL_MS = 10 * 60_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;

type ModelCache = {
  models: string[];
  expiresAt: number;
};

let cache: ModelCache | null = null;

function fallbackModels() {
  const configured = process.env.OPENAI_ALLOWED_MODELS;
  if (configured) {
    const parsed = configured
      .split(",")
      .map((model) => model.trim())
      .filter(Boolean);

    if (parsed.length > 0) return parsed;
  }

  return [process.env.OPENAI_MODEL ?? "gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"];
}

function withRateHeaders(response: NextResponse, rate: { limit: number; remaining: number; retryAfterSeconds: number }) {
  response.headers.set("X-RateLimit-Limit", String(rate.limit));
  response.headers.set("X-RateLimit-Remaining", String(rate.remaining));

  if (rate.retryAfterSeconds > 0) {
    response.headers.set("Retry-After", String(rate.retryAfterSeconds));
  }

  return response;
}

function isReasonableTextModel(modelId: string) {
  return (
    modelId.startsWith("gpt") ||
    modelId.startsWith("o1") ||
    modelId.startsWith("o3") ||
    modelId.startsWith("o4")
  );
}

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const rate = await checkRateLimit(ip, {
    windowMs: RATE_LIMIT_WINDOW_MS,
    limit: RATE_LIMIT_MAX_REQUESTS,
    prefix: "proposalcraft:models",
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

  const now = Date.now();
  if (cache && cache.expiresAt > now) {
    return withRateHeaders(
      NextResponse.json({
        models: cache.models,
        source: "cache",
      }),
      rate,
    );
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const models = fallbackModels();

    return withRateHeaders(
      NextResponse.json({
        models,
        source: "fallback",
        note: "OPENAI_API_KEY is missing, so fallback model list was used.",
      }),
      rate,
    );
  }

  try {
    const client = new OpenAI({ apiKey });
    const modelList = await client.models.list();

    const models = modelList.data
      .map((item) => item.id)
      .filter(isReasonableTextModel)
      .sort((a, b) => a.localeCompare(b));

    const usableModels = models.length > 0 ? models : fallbackModels();

    cache = {
      models: usableModels,
      expiresAt: now + CACHE_TTL_MS,
    };

    return withRateHeaders(
      NextResponse.json({
        models: usableModels,
        source: "openai",
      }),
      rate,
    );
  } catch (error) {
    console.error("model listing failed", error);

    const models = fallbackModels();

    return withRateHeaders(
      NextResponse.json({
        models,
        source: "fallback",
        note: "Could not fetch model list from OpenAI. Fallback list was used.",
      }),
      rate,
    );
  }
}
