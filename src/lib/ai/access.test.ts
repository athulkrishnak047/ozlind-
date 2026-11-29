import { describe, expect, it } from "vitest";
import { consumeAiRateLimit, getRequestClientKey } from "./access";

describe("AI access controls", () => {
  it("limits each client to eight requests per minute in local development", async () => {
    const client = `test-${Math.random()}`;
    for (let i = 0; i < 8; i += 1) expect(await consumeAiRateLimit(client, 10_000 + i)).toBe(true);
    expect(await consumeAiRateLimit(client, 10_100)).toBe(false);
    expect(await consumeAiRateLimit(client, 71_001)).toBe(true);
  });

  it("uses only a valid platform client-IP header", () => {
    const request = new Request("https://ozlind.test", {
      headers: {
        "x-real-ip": "203.0.113.24",
        "x-forwarded-for": "198.51.100.88"
      }
    });
    expect(getRequestClientKey(request)).toBe("203.0.113.24");
  });

  it("does not use malformed or oversized forwarded values as client keys", () => {
    const request = new Request("https://ozlind.test", {
      headers: { "x-real-ip": "client-controlled-invalid-value" }
    });
    expect(getRequestClientKey(request)).toBe("unknown");
  });
});
