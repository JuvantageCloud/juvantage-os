import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../db/client.js";
import { closePortalLoopsFromWorld, PORTAL_WATCH_SOURCE } from "./osPortalWatch.js";
import { reconcileOpenLoops } from "./osLoopLiveness.js";
import { listPortalPrefs, setPortalPref, loadPortalPrefs } from "./osPortalPrefs.js";

const userId = "portal-close-test-user";
const detectedAt = new Date(Date.now() - 20 * 60_000);

async function makePortalLoop(opts: { brand: string; host: string; label: string; title?: string }) {
  const uri = `https://${opts.host}/exam/register`;
  const loop = await prisma.loop.create({
    data: {
      userId,
      kind: "todo",
      band: "high",
      status: "proposed",
      title: opts.title ?? `Complete ${opts.label}`,
      summary: opts.label,
      source: PORTAL_WATCH_SOURCE,
      sourceRef: `watch:generic:${opts.host}/exam/register`,
      objectType: "form",
      canonicalUri: uri,
      evidenceJson: JSON.stringify({
        portalWatch: true,
        formSession: {
          vendorId: "generic",
          vendorLabel: opts.label,
          brand: opts.brand,
          host: opts.host,
          phase: "detected",
          detectedAt: detectedAt.toISOString(),
          lastUrl: uri,
          lastTitle: opts.label,
          dwellSecondsAtDetect: 40,
          sessionId: "s1",
          sources: [{ kind: "tab", ref: uri, label: opts.label, at: detectedAt.toISOString() }],
        },
      }),
    },
  });
  await prisma.proposal.create({
    data: { loopId: loop.id, userId, kind: "note", status: "pending_approval", title: "t", body: "b" },
  });
  return loop;
}

async function phaseOf(id: string) {
  const row = await prisma.loop.findUniqueOrThrow({ where: { id } });
  const ev = JSON.parse(row.evidenceJson ?? "{}") as {
    formSession?: { phase?: string; closure?: { via?: string } };
  };
  return { status: row.status, phase: ev.formSession?.phase, via: ev.formSession?.closure?.via };
}

describe("closePortalLoopsFromWorld", () => {
  beforeEach(async () => {
    await prisma.osAuditEvent.deleteMany({ where: { userId } });
    await prisma.proposal.deleteMany({ where: { userId } });
    await prisma.loop.deleteMany({ where: { userId } });
    await prisma.osMailThread.deleteMany({ where: { userId } });
    await prisma.osCalendarItem.deleteMany({ where: { userId } });
    await prisma.contextEvent.deleteMany({ where: { userId } });
    await prisma.contextSession.deleteMany({ where: { userId } });
    await prisma.portalHostPref.deleteMany({ where: { userId } });
  });

  it("closes on a confirmation email from the same brand (unseen domain)", async () => {
    const loop = await makePortalLoop({
      brand: "brandnewexam",
      host: "brandnewexam.io",
      label: "Kubernetes Associate exam",
    });
    await prisma.osMailThread.create({
      data: {
        userId,
        externalId: "m1",
        threadId: "m1",
        subject: "Your exam registration is confirmed",
        snippet: "You are registered for the Kubernetes Associate exam.",
        fromAddr: "no-reply@brandnewexam.io",
        lastMessageAt: new Date(),
      },
    });
    const { closed } = await closePortalLoopsFromWorld(userId);
    assert.equal(closed, 1);
    const r = await phaseOf(loop.id);
    assert.deepEqual(r, { status: "done", phase: "confirmed_closed", via: "gmail" });
    const pending = await prisma.proposal.count({
      where: { loopId: loop.id, status: "pending_approval" },
    });
    assert.equal(pending, 0);
  });

  it("ignores confirmation mail from before detection or from other vendors", async () => {
    const loop = await makePortalLoop({
      brand: "brandnewexam",
      host: "brandnewexam.io",
      label: "Kubernetes Associate exam",
    });
    await prisma.osMailThread.create({
      data: {
        userId,
        externalId: "old",
        threadId: "old",
        subject: "Your exam registration is confirmed",
        snippet: "brandnewexam",
        fromAddr: "no-reply@brandnewexam.io",
        lastMessageAt: new Date(detectedAt.getTime() - 3600_000),
      },
    });
    await prisma.osMailThread.create({
      data: {
        userId,
        externalId: "other",
        threadId: "other",
        subject: "Your order confirmation",
        snippet: "Thanks for shopping",
        fromAddr: "orders@shoes.com",
        lastMessageAt: new Date(),
      },
    });
    const { closed } = await closePortalLoopsFromWorld(userId);
    assert.equal(closed, 0);
    assert.equal((await phaseOf(loop.id)).status, "proposed");
  });

  it("closes on a calendar event created after detection that matches the task", async () => {
    const loop = await makePortalLoop({
      brand: "brandnewexam",
      host: "brandnewexam.io",
      label: "Kubernetes Associate exam",
    });
    await prisma.osCalendarItem.create({
      data: {
        userId,
        externalId: "c1",
        title: "Kubernetes Associate exam",
        startsAt: new Date(Date.now() + 7 * 86400_000),
        endsAt: new Date(Date.now() + 7 * 86400_000 + 3600_000),
        payloadJson: JSON.stringify({ created: new Date().toISOString() }),
      },
    });
    await closePortalLoopsFromWorld(userId);
    assert.equal((await phaseOf(loop.id)).via, "calendar");
  });

  it("does not close from a calendar event that already existed before detection", async () => {
    const loop = await makePortalLoop({
      brand: "brandnewexam",
      host: "brandnewexam.io",
      label: "Kubernetes Associate exam",
    });
    await prisma.osCalendarItem.create({
      data: {
        userId,
        externalId: "c-old",
        title: "Kubernetes Associate exam",
        startsAt: new Date(Date.now() + 7 * 86400_000),
        endsAt: new Date(Date.now() + 7 * 86400_000 + 3600_000),
        payloadJson: JSON.stringify({ created: new Date(detectedAt.getTime() - 86400_000).toISOString() }),
      },
    });
    const { closed } = await closePortalLoopsFromWorld(userId);
    assert.equal(closed, 0);
    assert.equal((await phaseOf(loop.id)).status, "proposed");
  });

  it("closes on a confirmation path for the same brand, not on the detected page", async () => {
    const loop = await makePortalLoop({
      brand: "brandnewexam",
      host: "brandnewexam.io",
      label: "Kubernetes Associate exam",
    });
    const session = await prisma.contextSession.create({ data: { userId } });
    await prisma.contextEvent.create({
      data: {
        userId,
        sessionId: session.id,
        kind: "window_read",
        url: "https://brandnewexam.io/exam/register",
        recordedAt: new Date(),
      },
    });
    assert.equal((await closePortalLoopsFromWorld(userId)).closed, 0);
    await prisma.contextEvent.create({
      data: {
        userId,
        sessionId: session.id,
        kind: "window_read",
        url: "https://pay.brandnewexam.io/registration/confirmed",
        recordedAt: new Date(),
      },
    });
    assert.equal((await closePortalLoopsFromWorld(userId)).closed, 1);
    assert.equal((await phaseOf(loop.id)).via, "url");
  });

  it("reconcileOpenLoops runs portal closure", async () => {
    const loop = await makePortalLoop({
      brand: "brandnewexam",
      host: "brandnewexam.io",
      label: "Kubernetes Associate exam",
    });
    await prisma.osMailThread.create({
      data: {
        userId,
        externalId: "m2",
        threadId: "m2",
        subject: "Booking confirmed",
        snippet: "brandnewexam: you are registered",
        fromAddr: "hello@brandnewexam.io",
        lastMessageAt: new Date(),
      },
    });
    const { closed } = await reconcileOpenLoops(userId);
    assert.equal(closed, 1);
    assert.equal((await phaseOf(loop.id)).status, "done");
  });
});

describe("portal prefs", () => {
  beforeEach(async () => {
    await prisma.osAuditEvent.deleteMany({ where: { userId } });
    await prisma.proposal.deleteMany({ where: { userId } });
    await prisma.loop.deleteMany({ where: { userId } });
    await prisma.portalHostPref.deleteMany({ where: { userId } });
  });

  it("stores host-only prefs and 'never' dismisses the open portal loop", async () => {
    const loop = await makePortalLoop({
      brand: "brandnewexam",
      host: "brandnewexam.io",
      label: "Kubernetes Associate exam",
    });
    const saved = await setPortalPref(userId, "https://www.brandnewexam.io/exam/register?x=1", "never");
    assert.equal(saved.host, "brandnewexam.io");
    const prefs = await loadPortalPrefs(userId);
    assert.ok(prefs.neverHosts.has("brandnewexam.io"));
    assert.equal((await phaseOf(loop.id)).status, "dismissed");
    assert.equal((await listPortalPrefs(userId)).length, 1);
    await setPortalPref(userId, "brandnewexam.io", "clear");
    assert.equal((await listPortalPrefs(userId)).length, 0);
  });

  it("refuses to watch blocked hosts", async () => {
    await assert.rejects(() => setPortalPref(userId, "chase.com", "watch"), /never watches/);
  });
});
