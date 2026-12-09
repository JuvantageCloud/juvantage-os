import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../db/client.js";
import { approveExecuteVerify, executeProposal, proposeForLoop } from "./osClose.js";
import { PORTAL_WATCH_SOURCE, closePortalLoopsFromWorld, maybeSurfacePortalWatchLoop } from "./osPortalWatch.js";
import { markPortalDone } from "./osPortalAssist.js";

const userId = "portal-assist-test-user";
const host = "brandnewexam.io";
const url = `https://${host}/exam/register`;
const detectedAt = new Date(Date.now() - 30 * 60_000);

async function wipe() {
  await prisma.approvalGrant.deleteMany({ where: { userId } });
  await prisma.osAuditEvent.deleteMany({ where: { userId } });
  await prisma.proposal.deleteMany({ where: { userId } });
  await prisma.loop.deleteMany({ where: { userId } });
  await prisma.osMailThread.deleteMany({ where: { userId } });
  await prisma.contextEvent.deleteMany({ where: { userId } });
  await prisma.contextSession.deleteMany({ where: { userId } });
}

async function makeLoop() {
  const loop = await prisma.loop.create({
    data: {
      userId,
      kind: "todo",
      band: "high",
      status: "proposed",
      title: "Complete — Register for the Kubernetes exam",
      summary: "Kubernetes exam",
      source: PORTAL_WATCH_SOURCE,
      sourceRef: `watch:generic:${host}/exam/register`,
      objectType: "form",
      routerConf: 0.7,
      canonicalUri: url,
      evidenceJson: JSON.stringify({
        portalWatch: true,
        formSession: {
          vendorId: "generic",
          vendorLabel: "Kubernetes exam",
          brand: "brandnewexam",
          host,
          matchSource: "generic",
          phase: "detected",
          detectedAt: detectedAt.toISOString(),
          lastUrl: url,
          lastTitle: "Register",
          dwellSecondsAtDetect: 40,
          sessionId: "s1",
          sources: [{ kind: "tab", ref: url, label: "x", at: detectedAt.toISOString() }],
        },
      }),
    },
  });
  return loop;
}

async function evidenceOf(id: string) {
  const row = await prisma.loop.findUniqueOrThrow({ where: { id } });
  return {
    status: row.status,
    fs: (JSON.parse(row.evidenceJson ?? "{}") as {
      formSession?: { phase?: string; closure?: { via?: string }; launchedAt?: string; staged?: string[] };
    }).formSession,
  };
}

describe("portal assist (Phase D)", () => {
  beforeEach(async () => {
    await wipe();
    await prisma.user.upsert({
      where: { id: userId },
      create: {
        id: userId,
        email: "assist-test@local",
        name: "Ada Tester",
        passwordHash: "x",
      },
      update: { email: "assist-test@local", name: "Ada Tester" },
    });
  });

  it("drafts a portal_assist proposal, never a mail reply", async () => {
    const loop = await makeLoop();
    const { proposal } = await proposeForLoop(userId, loop.id);
    assert.equal(proposal.kind, "portal_assist");
    assert.match(proposal.body, /fields, payment and any legal checkboxes/);
  });

  it("approve+execute opens the plan, stages clipboard, keeps the loop OPEN", async () => {
    const loop = await makeLoop();
    const { proposal } = await proposeForLoop(userId, loop.id);
    const res = await approveExecuteVerify(userId, proposal.id);

    const r = res.result as {
      mode: string;
      url: string;
      clipboardText: string;
      staged: string[];
      noSubmit: boolean;
    };
    assert.equal(r.mode, "portal_assist");
    assert.equal(r.noSubmit, true);
    assert.equal(r.url, url);
    assert.match(r.clipboardText, /Name: Ada Tester/);
    assert.match(r.clipboardText, /Email: assist-test@local/);
    assert.deepEqual(r.staged, ["name", "email", "task"]);

    // Launching is not completing.
    assert.equal(res.verified, false);
    const after = await evidenceOf(loop.id);
    assert.equal(after.status, "proposed");
    assert.equal(after.fs?.phase, "portal_launched");
    assert.deepEqual(after.fs?.staged, ["name", "email", "task"]);
  });

  it("does not persist clipboard values in the proposal or audit log", async () => {
    const loop = await makeLoop();
    const { proposal } = await proposeForLoop(userId, loop.id);
    await approveExecuteVerify(userId, proposal.id);
    const row = await prisma.proposal.findUniqueOrThrow({ where: { id: proposal.id } });
    const audits = await prisma.osAuditEvent.findMany({ where: { userId } });
    const blob = `${row.resultJson}${audits.map((a) => a.detailJson).join("")}`;
    assert.ok(!blob.includes("Ada Tester"));
    assert.ok(!blob.includes("assist-test@local"));
  });

  it("grant is single-use: a second execute cannot replay", async () => {
    const loop = await makeLoop();
    const { proposal } = await proposeForLoop(userId, loop.id);
    await approveExecuteVerify(userId, proposal.id);
    await assert.rejects(() => executeProposal(userId, proposal.id));
  });

  it("refuses to execute without approve", async () => {
    const loop = await makeLoop();
    const { proposal } = await proposeForLoop(userId, loop.id);
    await assert.rejects(() => executeProposal(userId, proposal.id), /Approve required/);
  });

  it("does not spend the grant when the link is not http(s)", async () => {
    const loop = await makeLoop();
    const { proposal } = await proposeForLoop(userId, loop.id);
    await prisma.loop.update({ where: { id: loop.id }, data: { canonicalUri: "javascript:alert(1)" } });
    await assert.rejects(() => approveExecuteVerify(userId, proposal.id), /valid http/);
    const consumed = await prisma.approvalGrant.count({
      where: { userId, proposalId: proposal.id, status: "consumed" },
    });
    assert.equal(consumed, 0);
  });

  it("a confirmation after launch closes the loop; a re-visit does not rewind it", async () => {
    const loop = await makeLoop();
    const { proposal } = await proposeForLoop(userId, loop.id);
    await approveExecuteVerify(userId, proposal.id);

    // Re-visit the same page for >30s: phase and anchor must survive.
    const session = await prisma.contextSession.create({ data: { userId } });
    const now = Date.now();
    for (const ageMs of [90_000, 5_000]) {
      await prisma.contextEvent.create({
        data: {
          userId,
          sessionId: session.id,
          kind: "window_read",
          url,
          title: "Register for the Kubernetes exam",
          recordedAt: new Date(now - ageMs),
        },
      });
    }
    await maybeSurfacePortalWatchLoop(userId, session.id);
    const revisited = await evidenceOf(loop.id);
    assert.equal(revisited.fs?.phase, "portal_launched");

    await prisma.osMailThread.create({
      data: {
        userId,
        externalId: "conf",
        threadId: "conf",
        subject: "Your exam registration is confirmed",
        snippet: "You are registered",
        fromAddr: `no-reply@${host}`,
        lastMessageAt: new Date(),
      },
    });
    assert.equal((await closePortalLoopsFromWorld(userId)).closed, 1);
    const done = await evidenceOf(loop.id);
    assert.equal(done.status, "done");
    assert.equal(done.fs?.phase, "confirmed_closed");
    assert.equal(done.fs?.closure?.via, "gmail");
  });

  it("manual 'I finished this' closes a portal loop and cancels pending proposals", async () => {
    const loop = await makeLoop();
    await proposeForLoop(userId, loop.id);
    const closed = await markPortalDone(userId, loop.id);
    assert.equal(closed?.status, "done");
    const after = await evidenceOf(loop.id);
    assert.equal(after.fs?.phase, "confirmed_closed");
    assert.equal(after.fs?.closure?.via, "manual");
    const pending = await prisma.proposal.count({ where: { loopId: loop.id, status: "pending_approval" } });
    assert.equal(pending, 0);
  });

  it("mark-done refuses non-portal loops", async () => {
    const other = await prisma.loop.create({
      data: { userId, kind: "reply_owed", title: "x", source: "gmail", sourceRef: "g1", objectType: "mail" },
    });
    assert.equal(await markPortalDone(userId, other.id), null);
  });
});

describe("portal assist — legacy drafts", () => {
  it("a legacy 'note' proposal on a portal loop can never execute (no Gmail path)", async () => {
    await wipe();
    await prisma.user.upsert({
      where: { id: userId },
      create: { id: userId, email: "assist-test@local", name: "Ada Tester", passwordHash: "x" },
      update: {},
    });
    const loop = await makeLoop();
    const legacy = await prisma.proposal.create({
      data: { loopId: loop.id, userId, kind: "note", status: "pending_approval", title: "old", body: "old" },
    });
    await assert.rejects(() => approveExecuteVerify(userId, legacy.id), /out of date/);
  });
});
