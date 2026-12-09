import watchlist from "./config/watched_domains.json";

export type WatchedVendorMatch = {
  vendorId: string;
  vendorLabel: string;
  routerConf: number;
  objectType: "form";
  intent: string;
  band?: string;
};

type WatchVendor = {
  id: string;
  label: string;
  matchHosts: string[];
  pathHints?: string[];
  confirmUrlPatterns?: string[];
  intentKeywords?: string[];
  band?: string;
};

function hostMatches(pattern: string, host: string): boolean {
  const h = host.toLowerCase();
  const p = pattern.toLowerCase();
  if (p.startsWith("*.")) {
    const suffix = p.slice(1);
    return h === p.slice(2) || h.endsWith(suffix);
  }
  return h === p || h.endsWith(`.${p}`);
}

function pathMatches(hints: string[] | undefined, pathname: string): boolean {
  if (!hints?.length) return true;
  const path = (pathname || "/").toLowerCase();
  return hints.some((hint) => {
    const h = hint.toLowerCase();
    if (h === "/" && (path === "/" || path === "")) return true;
    return path.includes(h);
  });
}

function titleBoost(keywords: string[] | undefined, title: string): boolean {
  if (!keywords?.length) return false;
  const t = title.toLowerCase();
  return keywords.some((k) => t.includes(k.toLowerCase()));
}

export function matchWatchedVendor(
  url: string | null | undefined,
  title?: string | null,
): WatchedVendorMatch | null {
  if (!url?.trim()) return null;
  let parsed: URL;
  try {
    parsed = new URL(url.trim().startsWith("http") ? url.trim() : `https://${url.trim()}`);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname;
  const titleStr = (title ?? "").trim();
  const defaults = watchlist.defaults as { routerConf: number };
  const vendors = watchlist.vendors as WatchVendor[];

  for (const vendor of vendors) {
    const hostHit = vendor.matchHosts.some((pattern) => hostMatches(pattern, host));
    if (!hostHit) continue;
    if (!pathMatches(vendor.pathHints, pathname)) continue;

    const boosted = titleBoost(vendor.intentKeywords, titleStr);
    return {
      vendorId: vendor.id,
      vendorLabel: vendor.label,
      routerConf: boosted ? Math.min(0.95, defaults.routerConf + 0.05) : defaults.routerConf,
      objectType: "form",
      intent: vendor.label,
      band: vendor.band,
    };
  }

  return null;
}

export function vendorConfirmPatterns(vendorId: string): string[] {
  const vendors = watchlist.vendors as WatchVendor[];
  const vendor = vendors.find((v) => v.id === vendorId);
  return vendor?.confirmUrlPatterns ?? [];
}

export { watchlist as watchedDomainsConfig };