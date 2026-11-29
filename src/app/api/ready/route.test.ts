import { afterEach, describe, expect, it } from "vitest";
import { GET } from "./route";

const originalGeminiKey = process.env.GEMINI_API_KEY;
const originalGroqKey = process.env.GROQ_API_KEY;

afterEach(() => {
  if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalGeminiKey;
  if (originalGroqKey === undefined) delete process.env.GROQ_API_KEY;
  else process.env.GROQ_API_KEY = originalGroqKey;
});

describe("GET /api/ready", () => {
  it("reports not-ready without a configured provider", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
    const response = GET();

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toMatchObject({
      ok: false,
      error: { code: "NOT_READY" }
    });
  });

  it("reports configuration readiness without exposing credentials", async () => {
    process.env.GEMINI_API_KEY = "test-only-secret";
    delete process.env.GROQ_API_KEY;
    const response = GET();
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("x-request-id")).toBeTruthy();
    expect(body).toContain('"status":"ready"');
    expect(body).not.toContain("test-only-secret");
    expect(body).not.toContain("GEMINI_API_KEY");
  });
});
