/** Strip query/hash before persisting browser URLs (avoid auth tokens in DB). */
export function sanitizeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    u.search = "";
    u.hash = "";
    return u.toString().slice(0, 500);
  } catch {
    const base = trimmed.split(/[?#]/)[0] ?? trimmed;
    return base.slice(0, 500);
  }
}