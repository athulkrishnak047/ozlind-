/**
 * Blocks browser-originated cross-site requests to expensive anonymous API routes.
 * This is a cost-abuse mitigation, not authentication or a replacement for rate limits.
 */
export function rejectCrossSiteRequest(request: Request): Response | null {
  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite === "cross-site") {
    return Response.json(
      { ok: false, error: { code: "CROSS_SITE_REQUEST", message: "Cross-origin requests are not allowed." } },
      { status: 403 }
    );
  }

  const origin = request.headers.get("origin");
  if (!origin) return null;

  try {
    if (new URL(origin).origin !== new URL(request.url).origin) {
      return Response.json(
        { ok: false, error: { code: "INVALID_ORIGIN", message: "Request origin is not allowed." } },
        { status: 403 }
      );
    }
  } catch {
    return Response.json(
      { ok: false, error: { code: "INVALID_ORIGIN", message: "Request origin is not valid." } },
      { status: 403 }
    );
  }

  return null;
}
