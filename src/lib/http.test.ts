import { describe, expect, it } from "vitest";
import { hasJsonContentType, jsonFailure, jsonPayload, jsonSuccess } from "./http";

describe("API response helpers", () => {
  it("returns a success envelope with a request ID and no-store headers", async () => {
    const response = jsonSuccess({ status: "ok" });
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("x-request-id")).toBe(body.requestId);
    expect(body).toMatchObject({ ok: true, data: { status: "ok" } });
    expect(body.requestId).toEqual(expect.any(String));
  });

  it("returns a safe, structured error envelope", async () => {
    const response = jsonFailure("INVALID_REQUEST", "The request is invalid.", 400);
    const body = await response.json();
    expect(response.status).toBe(400);
    expect(body).toMatchObject({
      ok: false,
      error: { code: "INVALID_REQUEST", message: "The request is invalid." }
    });
    expect(body.requestId).toEqual(expect.any(String));
  });

  it("adds request traceability without changing direct AI payload fields", async () => {
    const response = jsonPayload({ text: "Hello", provider: "gemini" });
    const body = await response.json();
    expect(body).toMatchObject({ text: "Hello", provider: "gemini" });
    expect(body.requestId).toEqual(expect.any(String));
    expect(response.headers.get("x-request-id")).toBe(body.requestId);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("accepts JSON media types and rejects ambiguous content types", () => {
    expect(hasJsonContentType(new Request("https://ozlind.test", {
      headers: { "content-type": "application/json; charset=utf-8" }
    }))).toBe(true);
    expect(hasJsonContentType(new Request("https://ozlind.test", {
      headers: { "content-type": "text/plain" }
    }))).toBe(false);
    expect(hasJsonContentType(new Request("https://ozlind.test", {
      headers: { "content-type": "application/jsonp" }
    }))).toBe(false);
  });
});
