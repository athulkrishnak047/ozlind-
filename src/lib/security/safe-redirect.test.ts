import { describe, expect, it } from "vitest";
import { safeInternalRedirect } from "./safe-redirect";

describe("safeInternalRedirect", () => {
  const origin = "https://ozlind.example";
  it("keeps safe same-origin paths and query strings", () => {
    expect(safeInternalRedirect("/settings?tab=privacy#data", origin)).toBe("/settings?tab=privacy#data");
  });
  it("rejects absolute and protocol-relative external URLs", () => {
    expect(safeInternalRedirect("https://evil.example/login", origin)).toBe("/workspace");
    expect(safeInternalRedirect("//evil.example/login", origin)).toBe("/workspace");
  });
  it("rejects backslash-based host confusion", () => {
    expect(safeInternalRedirect("/\\\\evil.example/login", origin)).toBe("/workspace");
  });
  it("uses the fallback for malformed or missing values", () => {
    expect(safeInternalRedirect(null, origin)).toBe("/workspace");
    expect(safeInternalRedirect("settings", origin)).toBe("/workspace");
  });
});
