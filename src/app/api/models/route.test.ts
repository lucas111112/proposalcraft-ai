import { describe, expect, it } from "vitest";

import { GET } from "./route";

describe("GET /api/models", () => {
  it("returns fallback models without OPENAI_API_KEY", async () => {
    const previous = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    const request = new Request("http://localhost/api/models", {
      headers: {
        "x-forwarded-for": "203.0.113.200",
      },
    });

    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(Array.isArray(data.models)).toBe(true);
    expect(data.models.length).toBeGreaterThan(0);

    if (previous) {
      process.env.OPENAI_API_KEY = previous;
    }
  });
});
