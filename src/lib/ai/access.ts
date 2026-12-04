import { createHash } from "node:crypto";
import { isIP } from "node:net";

const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 8;
const MAX_CLIENT_ENTRIES = 5_000;
const SHARED_LIMITER_TIMEOUT_MS = 2_000;

// Local protection is useful for development only; serverless instances do not share memory.
const requestsByClient = new Map<string, number[]>();

export class RateLimitUnavailableError extends Error {
  constructor() {
    super("The shared rate limiter is unavailable.");
    this.name = "RateLimitUnavailableError";
  }
}

export function getRequestClientKey(request: Request): string {
  const value = request.headers.get("x-real-ip")?.trim();
  return value && isIP(value) !== 0 ? value : "unknown";
}

function consumeLocalRateLimit(clientKey: string, now: number): boolean {
  const recent = (requestsByClient.get(clientKey) ?? []).filter((timestamp) => now - timestamp < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    requestsByClient.set(clientKey, recent);
    return false;
  }
  recent.push(now);
  requestsByClient.set(clientKey, recent);

  if (requestsByClient.size > MAX_CLIENT_ENTRIES) {
    for (const [key, timestamps] of requestsByClient) {
      if (timestamps.every((timestamp) => now - timestamp >= WINDOW_MS)) requestsByClient.delete(key);
    }
    if (requestsByClient.size > MAX_CLIENT_ENTRIES) {
      const oldestKey = requestsByClient.keys().next().value;
      if (oldestKey) requestsByClient.delete(oldestKey);
    }
  }
  return true;
}

async function consumeSharedRateLimit(clientKey: string, now: number): Promise<boolean> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    if (process.env.NODE_ENV === "production") throw new RateLimitUnavailableError();
    return consumeLocalRateLimit(clientKey, now);
  }

  let endpoint: URL;
  try {
    endpoint = new URL(url);
    if (endpoint.protocol !== "https:") throw new Error("HTTPS required");
  } catch {
    throw new RateLimitUnavailableError();
  }

  // One atomic Redis script prevents races across concurrent/serverless instances.
  const script = [
    "local key = KEYS[1]",
    "local now = tonumber(ARGV[1])",
    "local window = tonumber(ARGV[2])",
    "local limit = tonumber(ARGV[3])",
    "redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)",
    "local count = redis.call('ZCARD', key)",
    "if count >= limit then return 0 end",
    "redis.call('ZADD', key, now, tostring(now) .. ':' .. redis.call('INCR', key .. ':seq'))",
    "redis.call('PEXPIRE', key, window)",
    "redis.call('PEXPIRE', key .. ':seq', window)",
    "return 1"
  ].join("\n");

  const digest = createHash("sha256").update(clientKey || "unknown").digest("hex");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SHARED_LIMITER_TIMEOUT_MS);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(["EVAL", script, "1", `ozlind:ai-rate:${digest}`, String(now), String(WINDOW_MS), String(MAX_REQUESTS_PER_WINDOW)]),
      cache: "no-store",
      signal: controller.signal
    });
    if (!response.ok) throw new RateLimitUnavailableError();
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== "object" || !("result" in payload)) throw new RateLimitUnavailableError();
    const result = (payload as { result?: unknown }).result;
    if (result === 1) return true;
    if (result === 0) return false;
    throw new RateLimitUnavailableError();
  } catch {
    throw new RateLimitUnavailableError();
  } finally {
    clearTimeout(timeout);
  }
}

export async function consumeAiRateLimit(clientKey: string, now = Date.now()): Promise<boolean> {
  return consumeSharedRateLimit(clientKey || "unknown", now);
}
