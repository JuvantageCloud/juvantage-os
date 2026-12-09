/**
 * Generic portal intent — scores ANY browser URL + title (no per-vendor list needed),
 * then layers per-user watch/never preferences and a hard privacy blocklist.
 * The shipped vendor list (watched_domains.json) only adds confidence for known hosts.
 */
import { matchWatchedVendor, type WatchedVendorMatch } from "./watchedVendor.js";

export type PortalMatchSource = "user" | "vendor" | "generic";

export type PortalIntentMatch = {
  vendorId: string;
  vendorLabel: string;
  routerConf: number;
  objectType: "form";
  intent: string;
  band?: string;
  source: PortalMatchSource;
  score: number;
  /** Registrable brand label (e.g. "certiverse") used to correlate mail / calendar. */
  brand: string;
  host: string;
  tokens: string[];
};

export type PortalPrefs = {
  watchHosts?: ReadonlySet<string> | readonly string[];
  neverHosts?: ReadonlySet<string> | readonly string[];
};

/** Strong intent words (whole token or plural). */
const INTENT_STEMS = [
  "register",
  "registration",
  "enroll",
  "enrollment",
  "checkout",
  "booking",
  "reserve",
  "reservation",
  "schedule",
  "scheduling",
  "appointment",
  "exam",
  "certification",
  "certified",
  "voucher",
  "apply",
  "application",
  "renew",
  "renewal",
  "permit",
  "license",
  "licence",
  "admission",
  "enrol",
  "tickets",
  "reregister",
];

/** Docs / marketing noise — pull the score down. */
const NOISE_TOKENS = new Set([
  "blog",
  "docs",
  "documentation",
  "wiki",
  "news",
  "press",
  "careers",
  "jobs",
  "pricing",
  "forum",
  "community",
  "github",
  "stackoverflow",
  "youtube",
  "reddit",
  "twitter",
  "facebook",
  "linkedin",
  "wikipedia",
]);

/** Never watch / never ship URLs from these (privacy first, even over user "watch"). */
const BLOCKED_HOST_SUBSTR = [
  "1password",
  "lastpass",
  "bitwarden",
  "dashlane",
  "keepersecurity",
  "bank",
  "chase.com",
  "wellsfargo",
  "capitalone",
  "citi.com",
  "schwab",
  "fidelity.com",
  "vanguard.com",
  "coinbase",
  "kraken.com",
  "robinhood",
  "mail.google.com",
  "outlook.live.com",
  "outlook.office",
  "accounts.google.com",
  "login.microsoftonline",
  "appleid.apple.com",
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
];

export const PORTAL_GENERIC_THRESHOLD = 0.5;

const MULTI_TLD_SECOND = new Set(["co", "com", "org", "net", "gov", "edu", "ac"]);

function parseUrl(url: string | null | undefined): URL | null {
  if (!url?.trim()) return null;
  try {
    const t = url.trim();
    return new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    return null;
  }
}

function toSet(v: ReadonlySet<string> | readonly string[] | undefined): Set<string> {
  if (!v) return new Set();
  return new Set([...v].map((h) => normalizeHost(h)));
}

export function normalizeHost(raw: string): string {
  const parsed = parseUrl(raw);
  const host = (parsed?.hostname ?? raw).toLowerCase().trim();
  return host.replace(/^www\./, "");
}

/** Registrable-ish brand label: success.certiverse.com → certiverse; foo.co.uk → foo. */
export function hostBrand(host: string): string {
  const parts = normalizeHost(host).split(".").filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? "";
  if (parts.length >= 3 && MULTI_TLD_SECOND.has(parts[parts.length - 2]!)) {
    return parts[parts.length - 3]!;
  }
  return parts[parts.length - 2]!;
}

export function isBlockedPortalHost(host: string): boolean {
  const h = normalizeHost(host);
  return BLOCKED_HOST_SUBSTR.some((b) => h.includes(b));
}

function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);
}

function stemHits(tokens: string[]): string[] {
  const hits = new Set<string>();
  for (const t of tokens) {
    for (const stem of INTENT_STEMS) {
      // Exact or plural only — prefix matching would hit "example", "bookmarks", etc.
      if (t === stem || t === `${stem}s`) {
        hits.add(stem);
        break;
      }
    }
  }
  return [...hits];
}

export type PortalIntentScore = {
  score: number;
  tokens: string[];
  noisy: boolean;
  pathHits: string[];
  titleHits: string[];
  hostHits: string[];
};

export function scorePortalIntent(
  url: string | null | undefined,
  title?: string | null,
): PortalIntentScore {
  const empty: PortalIntentScore = {
    score: 0,
    tokens: [],
    noisy: false,
    pathHits: [],
    titleHits: [],
    hostHits: [],
  };
  const parsed = parseUrl(url);
  if (!parsed) return empty;

  const hostTokens = tokenize(parsed.hostname);
  const pathTokens = tokenize(parsed.pathname);
  const titleTokens = tokenize(title ?? "");

  const hostHits = stemHits(hostTokens);
  const pathHits = stemHits(pathTokens);
  const titleHits = stemHits(titleTokens);

  const noisy = [...hostTokens, ...pathTokens].some((t) => NOISE_TOKENS.has(t));

  let score = 0;
  if (hostHits.length) score += 0.2;
  if (pathHits.length) score += 0.3;
  if (titleHits.length) score += 0.3;
  const distinct = new Set([...hostHits, ...pathHits, ...titleHits]);
  score += Math.min(0.2, Math.max(0, distinct.size - 1) * 0.1);
  if (noisy) score -= 0.3;

  return {
    score: Math.max(0, Math.min(1, Number(score.toFixed(3)))),
    tokens: [...distinct],
    noisy,
    pathHits,
    titleHits,
    hostHits,
  };
}

/**
 * Gate for unknown sites (no vendor / no user "watch"): the URL path AND the page title
 * must both carry intent tokens, and the page must not look like docs / blog / news.
 * Title-only or path-only never surfaces (kills blog / marketing spam).
 */
export function passesStrictPortalHeuristic(
  url: string | null | undefined,
  title?: string | null,
): boolean {
  const s = scorePortalIntent(url, title);
  return (
    s.score >= PORTAL_GENERIC_THRESHOLD &&
    s.pathHits.length > 0 &&
    s.titleHits.length > 0 &&
    !s.noisy
  );
}

function titleCase(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** Label for unknown sites — page title if useful, else host brand. */
export function derivePortalLabel(host: string, title?: string | null): string {
  const brand = titleCase(hostBrand(host));
  const t = (title ?? "").trim();
  if (t.length >= 4) {
    const first = t.split(/\s[|–—-]\s/)[0]?.trim() ?? t;
    const short = first.length > 60 ? `${first.slice(0, 57)}…` : first;
    return short || brand;
  }
  return brand || host;
}

function genericRouterConf(score: number): number {
  return Math.max(0.6, Math.min(0.8, 0.55 + (score - PORTAL_GENERIC_THRESHOLD) * 0.5));
}

function fromVendor(
  v: WatchedVendorMatch,
  host: string,
  score: PortalIntentScore,
): PortalIntentMatch {
  return {
    vendorId: v.vendorId,
    vendorLabel: v.vendorLabel,
    routerConf: v.routerConf,
    objectType: "form",
    intent: v.intent,
    band: v.band,
    source: "vendor",
    score: Math.max(score.score, 0.9),
    brand: hostBrand(host),
    host,
    tokens: score.tokens,
  };
}

/**
 * Single entry point: blocklist → user never → user watch → shipped vendor → generic score.
 */
export function matchPortalIntent(
  url: string | null | undefined,
  title?: string | null,
  prefs?: PortalPrefs,
): PortalIntentMatch | null {
  const parsed = parseUrl(url);
  if (!parsed) return null;
  const host = normalizeHost(parsed.hostname);
  if (!host || isBlockedPortalHost(host)) return null;

  const never = toSet(prefs?.neverHosts);
  if (never.has(host)) return null;

  const scored = scorePortalIntent(url, title);

  const watch = toSet(prefs?.watchHosts);
  if (watch.has(host)) {
    return {
      vendorId: "generic",
      vendorLabel: derivePortalLabel(host, title),
      routerConf: 0.85,
      objectType: "form",
      intent: "user-watched site",
      band: "high",
      source: "user",
      score: Math.max(scored.score, 0.85),
      brand: hostBrand(host),
      host,
      tokens: scored.tokens,
        };
  }

  const vendor = matchWatchedVendor(url, title);
  if (vendor) return fromVendor(vendor, host, scored);

  // Unknown site: a single weak signal is never enough — path AND title must agree.
  if (!passesStrictPortalHeuristic(url, title)) return null;

  return {
    vendorId: "generic",
    vendorLabel: derivePortalLabel(host, title),
    routerConf: genericRouterConf(scored.score),
    objectType: "form",
    intent: scored.tokens.join(", "),
    band: "high",
    source: "generic",
    score: scored.score,
    brand: hostBrand(host),
    host,
    tokens: scored.tokens,
  };
}

/** Confirmation-style PATH tokens (never host — avoids success.vendor.com help centers). */
const CONFIRM_PATH_RE =
  /(^|[\/_-])(confirm|confirmed|confirmation|thank-?you|thanks|receipt|complete|completed|success|registered)([\/_.-]|$)/i;

export function looksLikeConfirmationPath(url: string | null | undefined): boolean {
  const parsed = parseUrl(url);
  if (!parsed) return false;
  return CONFIRM_PATH_RE.test(parsed.pathname);
}

const CONFIRM_TEXT_RE =
  /(registration (is )?confirmed|you(?:'| a)?re registered|you are registered|booking confirmed|order confirmation|confirmation (of|for)|your (exam|appointment|reservation|booking|registration)|receipt|scheduled|thank you for (registering|booking|your (order|purchase|registration))|voucher|you(?:'| ha)?ve (registered|booked|scheduled))/i;

export function looksLikeConfirmationText(text: string | null | undefined): boolean {
  return CONFIRM_TEXT_RE.test(text ?? "");
}
