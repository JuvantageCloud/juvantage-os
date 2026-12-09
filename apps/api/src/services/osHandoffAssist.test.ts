import assert from "node:assert/strict";
import { describe, it, before, after } from "node:test";
import { prisma } from "../db/client.js";
import { approveExecuteVerify, proposeForLoop } from "./osClose.js";
import { markHandoffDone } from "./osHandoffAssist.js";
import { ensureDevFixtures, DEV_FIXTURE_SOURCE } from "./osDevFixtures.js";

describe("handoff_assist", () => {
  let userId: string;

  before(async () => {
    const user = await prisma.user.findFirst({ where: { email: "john@juvantage.com" } });
    assert.ok(user);
    userId = user.id;
    await ensureDevFixtures(userId);
  });

  after(async () => {
    await prisma.$disconnect();
  });

  it("Kayode arbiter fixture → approve-send stays open until mark done", async () => {
    let loop = await prisma.loop.findFirst({
      where: { userId, source: DEV_FIXTURE_SOURCE, sourceRef: "arbiter-kayode-notes" },
    });
    assert.ok(loop);
    if (loop.status === "done") {
      loop = await prisma.loop.update({
        where: { id: loop.id },
        data: {
          status: "proposed",
          band: "critical",
          evidenceJson: JSON.stringify({
            fixture: true,
            arbiter: {
              captureApp: "Notes",
              captureLine: "- [ ] text Kayode to check on the local event arbiter fix",
              headline: "Message Kayode",
              summary: "Confirm the local event arbiter fix.",
              channel: "Messages",
              recipient: "Kayode",
              handoffPhase: "proposed",
              confidence: 0.94,
            },
          }),
        },
      });
      await prisma.proposal.updateMany({
        where: { loopId: loop.id, userId },
        data: { status: "cancelled" },
      });
    }
    const { proposal } = await proposeForLoop(userId, loop.id);
    assert.equal(proposal.kind, "handoff_assist");

    const res = await approveExecuteVerify(userId, proposal.id);
    assert.equal(res.verified, false);
    assert.equal((res.result as { mode?: string }).mode, "handoff_assist");

    const open = await prisma.loop.findFirstOrThrow({ where: { id: loop.id } });
    assert.equal(open.status, "proposed");
    const ev = JSON.parse(open.evidenceJson ?? "{}") as {
      arbiter?: { handoffPhase?: string };
    };
    assert.equal(ev.arbiter?.handoffPhase, "staged_handoff");

    const closed = await markHandoffDone(userId, loop.id);
    assert.ok(closed);
    assert.equal(closed.status, "done");
  });
});