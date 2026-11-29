const FALLBACK_SITE_URL = "https://ozlind-git-main-ozlind-enterprise.vercel.app";

function resolveSiteUrl(): URL {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!configured) return new URL(FALLBACK_SITE_URL);

  try {
    const parsed = new URL(configured);
    if (
      (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
      parsed.username ||
      parsed.password
    ) {
      return new URL(FALLBACK_SITE_URL);
    }
    return new URL(parsed.origin);
  } catch {
    return new URL(FALLBACK_SITE_URL);
  }
}

/** Set NEXT_PUBLIC_SITE_URL to the canonical HTTPS origin before production launch. */
export const siteUrl = resolveSiteUrl();
