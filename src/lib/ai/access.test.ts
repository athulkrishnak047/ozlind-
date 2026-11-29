import { afterEach, describe, expect, it } from "vitest";
import { consumeAiRateLimit, getRequestClientKey } from "./access";

const originalUrl = process.env.UPSTASH_REDIS_REST_URL;
const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN;
const originalNodeEnv = process.env.NODE_ENV;

afterEach(() => {
  if (originalUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
  else process.env.UPSTASH_REDIS_REST_URL = originalUrl;
  if (originalToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
  else process.env.UPSTASH_REDIS_REST_TOKEN = originalToken;
  process.env.NODE_ENV = originalNodeEnv;
});

describe("AI access controls", () => {
  it("limits each client to eight requests per minute in local development", async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    const client = `test-${Math.random()}`;
    for (let i = 0; i < 8; i += 1) expect(await consumeAiRateLimit(client, 10_000 + i)).toBe(true);
    expect(await consumeAiRateLimit(client, 10_100)).toBe(false);
    expect(await consumeAiRateLimit(client, 71_001)).toBe(true);
  });

  it("fails closed in production when shared rate limiting is not configured", async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    process.env.NODE_ENV = "production";
    await expect(consumeAiRateLimit("203.0.113.90")).rejects.toThrow("shared rate limiter");
  });

  it("uses only a valid platform client-IP header", () => {
    const request = new Request("https://ozlind.test", {
      headers: { "x-real-ip": "203.0.113.24", "x-forwarded-for": "198.51.100.88" }
    });
    expect(getRequestClientKey(request)).toBe("203.0.113.24");
  });

  it("does not use malformed forwarded values as client keys", () => {
    const request = new Request("https://ozlind.test", {
      headers: { "x-real-ip": "client-controlled-invalid-value" }
    });
    expect(getRequestClientKey(request)).toBe("unknown");
  });
});
