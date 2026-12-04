import { describe, expect, it } from "vitest";
import { rejectCrossSiteRequest } from "./origin";

describe("cross-origin API guard", () => {
  it("rejects requests marked as cross-site", () => {
    const request = new Request("https://ozlind.test/api/chat", {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" }
    });
    expect(rejectCrossSiteRequest(request)?.status).toBe(403);
  });

  it("rejects a mismatched Origin header", () => {
    const request = new Request("https://ozlind.test/api/chat", {
      method: "POST",
      headers: { origin: "https://attacker.test" }
    });
    expect(rejectCrossSiteRequest(request)?.status).toBe(403);
  });

  it("allows a same-origin request", () => {
    const request = new Request("https://ozlind.test/api/chat", {
      method: "POST",
      headers: { origin: "https://ozlind.test", "sec-fetch-site": "same-origin" }
    });
    expect(rejectCrossSiteRequest(request)).toBeNull();
  });

  it("allows non-browser requests without Origin metadata", () => {
    const request = new Request("https://ozlind.test/api/chat", { method: "POST" });
    expect(rejectCrossSiteRequest(request)).toBeNull();
  });
});
