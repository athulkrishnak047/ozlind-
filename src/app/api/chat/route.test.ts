import { afterEach, describe, expect, it } from "vitest";
import { POST } from "./route";

const originalGeminiKey = process.env.GEMINI_API_KEY;
const originalGroqKey = process.env.GROQ_API_KEY;

afterEach(() => {
  if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalGeminiKey;
  if (originalGroqKey === undefined) delete process.env.GROQ_API_KEY;
  else process.env.GROQ_API_KEY = originalGroqKey;
});

describe("POST /api/chat public access", () => {
  it("does not require a visitor-supplied service token", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
    const response = await POST(new Request("https://ozlind.test/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": "203.0.113.41" },
      body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
    }));

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: { code: "PROVIDERS_NOT_CONFIGURED" }
    });
  });

  it("rejects non-JSON requests before attempting provider work", async () => {
    const response = await POST(new Request("https://ozlind.test/api/chat", {
      method: "POST",
      headers: { "content-type": "text/plain", "x-real-ip": "203.0.113.42" },
      body: "{}"
    }));

    expect(response.status).toBe(415);
    expect(response.headers.get("x-request-id")).toBeTruthy();
    expect(await response.json()).toMatchObject({
      ok: false,
      error: { code: "INVALID_CONTENT_TYPE" }
    });
  });
});
