/**
 * Per-user portal learning: watch / never at host level (no paths or queries stored).
 */
import { normalizeHost, isBlockedPortalHost, type PortalPrefs } from "@juvantage/shared";
import { prisma } from "../db/client.js";

export type PortalPrefMode = "watch" | "never";

export async function loadPortalPrefs(userId: string): Promise<{
  watchHosts: Set<string>;
  neverHosts: Set<string>;
}> {
  const rows = await prisma.portalHostPref.findMany({ where: { userId } });
  const watchHosts = new Set<string>();
  const neverHosts = new Set<string>();
  for (const r of rows) {
    if (r.mode === "watch") watchHosts.add(r.host);
    else if (r.mode === "never") neverHosts.add(r.host);
  }
  return { watchHosts, neverHosts };
}

export async function listPortalPrefs(userId: string) {
  const rows = await prisma.portalHostPref.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
  });
  return rows.map((r) => ({ host: r.host, mode: r.mode as PortalPrefMode, updatedAt: r.updatedAt }));
}

export class PortalPrefError extends Error {
  constructor(
    message: string,
    public readonly code: "invalid_host" | "blocked_host",
  ) {
    super(message);
  }
}

/** mode "clear" removes the preference. Accepts a host or a full URL. */
export async function setPortalPref(
  userId: string,
  hostOrUrl: string,
  mode: PortalPrefMode | "clear",
): Promise<{ host: string; mode: PortalPrefMode | "clear" }> {
  const host = normalizeHost(hostOrUrl);
  if (!host || !host.includes(".")) throw new PortalPrefError("Enter a valid site.", "invalid_host");
  if (mode === "watch" && isBlockedPortalHost(host)) {
    throw new PortalPrefError("Jos never watches banking, password or mail sites.", "blocked_host");
  }

  if (mode === "clear") {
    await prisma.portalHostPref.deleteMany({ where: { userId, host } });
    return { host, mode };
  }
  await prisma.portalHostPref.upsert({
    where: { userId_host: { userId, host } },
    create: { userId, host, mode },
    update: { mode },
  });

  // "Never" also closes any open portal loop for that host.
  if (mode === "never") {
    const open = await prisma.loop.findMany({
      where: {
        userId,
        source: "portal_watch",
        status: { in: ["open", "proposed", "snoozed"] },
      },
    });
    for (const loop of open) {
      const uri = loop.canonicalUri ?? "";
      if (uri && normalizeHost(uri) === host) {
        await prisma.loop.update({ where: { id: loop.id }, data: { status: "dismissed", band: "quiet" } });
        await prisma.osAuditEvent.create({
          data: {
            userId,
            loopId: loop.id,
            action: "portal_never",
            detailJson: JSON.stringify({ host }),
          },
        });
      }
    }
  }
  return { host, mode };
}

export type { PortalPrefs };
