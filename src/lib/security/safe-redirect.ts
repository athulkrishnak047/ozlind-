export function safeInternalRedirect(
  candidate: string | null | undefined,
  origin: string,
  fallback = "/workspace"
): string {
  if (!candidate || !candidate.startsWith("/")) return fallback;
  try {
    const target = new URL(candidate, origin);
    if (target.origin !== origin) return fallback;
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return fallback;
  }
}
