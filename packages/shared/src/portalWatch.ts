import { watchedDomainsConfig } from "./watchedVendor.js";
import { matchPortalIntent, type PortalIntentMatch, type PortalPrefs } from "./portalIntent.js";

export type PortalDwellEvent = {
  url: string | null;
  title?: string | null;
  recordedAtMs: number;
};

export type PortalDwellCandidate = {
  match: PortalIntentMatch;
  url: string;
  title: string | null;
  dwellMs: number;
  sourceRef: string;
  firstSeenMs: number;
};

/** Stable loop key — host + path, no query/hash (url must already be sanitized). */
export function portalWatchSourceRef(vendorId: string, sanitizedUrl: string): string {
  try {
    const u = new URL(
      sanitizedUrl.startsWith("http") ? sanitizedUrl : `https://${sanitizedUrl}`,
    );
    const path = u.pathname.replace(/\/$/, "") || "/";
    return `watch:${vendorId}:${u.hostname.toLowerCase()}${path}`;
  } catch {
    return `watch:${vendorId}:${sanitizedUrl.slice(0, 120)}`;
  }
}

export function portalDwellSeconds(): number {
  const raw = (watchedDomainsConfig as { defaults?: { dwellSeconds?: number } }).defaults
    ?.dwellSeconds;
  return typeof raw === "number" && raw > 0 ? raw : 30;
}

/**
 * First watched URL in the session that has been present ≥ dwellSeconds.
 * One candidate per sourceRef (longest dwell wins among ties).
 */
export function pickPortalDwellCandidate(
  events: PortalDwellEvent[],
  dwellSeconds: number = portalDwellSeconds(),
  nowMs: number = Date.now(),
  prefs?: PortalPrefs,
): PortalDwellCandidate | null {
  const dwellMsRequired = dwellSeconds * 1000;
  const groups = new Map<
    string,
    { match: PortalIntentMatch; url: string; title: string | null; firstSeenMs: number }
  >();

  for (const ev of events) {
    const url = ev.url?.trim();
    if (!url) continue;
    const match = matchPortalIntent(url, ev.title, prefs);
    if (!match) continue;
    const sourceRef = portalWatchSourceRef(match.vendorId, url);
    const firstSeenMs = ev.recordedAtMs;
    const prev = groups.get(sourceRef);
    if (!prev) {
      groups.set(sourceRef, {
        match,
        url,
        title: ev.title ?? null,
        firstSeenMs,
      });
    } else {
      groups.set(sourceRef, {
        match,
        url,
        title: ev.title ?? prev.title,
        firstSeenMs: Math.min(prev.firstSeenMs, firstSeenMs),
      });
    }
  }

  let best: PortalDwellCandidate | null = null;
  for (const [sourceRef, g] of groups) {
    const dwellMs = nowMs - g.firstSeenMs;
    if (dwellMs < dwellMsRequired) continue;
    const row: PortalDwellCandidate = {
      match: g.match,
      url: g.url,
      title: g.title,
      dwellMs,
      sourceRef,
      firstSeenMs: g.firstSeenMs,
    };
    if (!best || row.dwellMs > best.dwellMs) best = row;
  }
  return best;
}