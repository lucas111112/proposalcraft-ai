import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { POST, __testUtils } from "./route";

const originalOpenAiKey = process.env.OPENAI_API_KEY;
const originalOpenAiModel = process.env.OPENAI_MODEL;
const originalTrustProxyHeaders = process.env.TRUST_PROXY_HEADERS;

const validPayload = {
  businessName: "Lumen Studio",
  businessType: "Web design agency",
  targetMarket: "Local service businesses",
  leadMessage:
    "We are looking for a better website funnel and a stronger lead conversion process across three clinic locations.",
  budgetContext: "$2k - $5k monthly",
  desiredOutcome: "Increase qualified consultation bookings by at least 30% in 60 days",
  tone: "consultative",
} as const;

function buildRequest(
  payload: object,
  headers: Record<string, string> = {},
  ip = "198.51.100.24",
) {
  return new Request("http://localhost/api/generate-proposal", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
      ...headers,
    },
    body: JSON.stringify(payload),
  });
}

beforeEach(() => {
  __testUtils.clearRateLimitStore();
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_MODEL;
  process.env.TRUST_PROXY_HEADERS = "true";
});

afterAll(() => {
  if (originalOpenAiKey) {
    process.env.OPENAI_API_KEY = originalOpenAiKey;
  } else {
    delete process.env.OPENAI_API_KEY;
  }

  if (originalOpenAiModel) {
    process.env.OPENAI_MODEL = originalOpenAiModel;
  } else {
    delete process.env.OPENAI_MODEL;
  }

  if (originalTrustProxyHeaders) {
    process.env.TRUST_PROXY_HEADERS = originalTrustProxyHeaders;
  } else {
    delete process.env.TRUST_PROXY_HEADERS;
  }
});

describe("POST /api/generate-proposal", () => {
  it("returns fallback response when OPENAI_API_KEY is missing", async () => {
    const response = await POST(buildRequest(validPayload));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.source).toBe("fallback");
    expect(data.data.offerOptions).toHaveLength(3);
    expect(typeof data.data.qualificationScore).toBe("number");
  });

  it("returns 400 for invalid input payload", async () => {
    const response = await POST(
      buildRequest({
        ...validPayload,
        leadMessage: "too short",
      }),
    );

    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe("Invalid input");
    expect(Array.isArray(data.issues)).toBe(true);
  });

  it("returns 413 for oversized payload even before schema validation", async () => {
    const response = await POST(
      buildRequest({
        ...validPayload,
        leadMessage: "A".repeat(25_000),
      }),
    );

    const data = await response.json();

    expect(response.status).toBe(413);
    expect(data.error).toBe("Request body is too large");
  });

  it("returns 429 when rate limit is exceeded", async () => {
    for (let index = 0; index < 20; index += 1) {
      const response = await POST(buildRequest(validPayload, {}, "203.0.113.10"));
      expect(response.status).toBe(200);
    }

    const blocked = await POST(buildRequest(validPayload, {}, "203.0.113.10"));

    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).not.toBeNull();
  });
});
