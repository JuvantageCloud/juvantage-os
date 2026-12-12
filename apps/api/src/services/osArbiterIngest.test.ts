import assert from "node:assert/strict";
import { describe, it, before, after } from "node:test";
import { prisma } from "../db/client.js";
import { ingestArbiterDelta, ARBITER_SOURCE } from "./osArbiterIngest.js";
import { readLoopArbiter } from "@juvantage/shared";

describe("arbiter ingest", () => {
  let userId: string;

  before(async () => {
    const user = await prisma.user.findFirst({ where: { email: "john@juvantage.com" } });
    assert.ok(user);
    userId = user.id;
  });

  after(async () => {
    await prisma.$disconnect();
  });

  it("surfaces handoff loop from Notes-style line", async () => {
    const line = "- [ ] text Kayode to check on the local event arbiter fix";
    const res = await ingestArbiterDelta(userId, {
      app: "Notes",
      bundleId: "com.apple.Notes",
      activeLine: line,
      windowTitle: "Engineering Sync",
    });
    assert.equal(res.surfaced, true);
    if (!res.surfaced) return;
    assert.equal(res.loop.source, ARBITER_SOURCE);
    const arb = readLoopArbiter(res.loop.evidence);
    assert.equal(arb?.recipient, "Kayode");
    assert.equal(arb?.captureLine, line);

    const again = await ingestArbiterDelta(userId, {
      app: "Notes",
      activeLine: line,
    });
    assert.equal(again.surfaced, true);
    if (again.surfaced) assert.equal(again.fresh, false);
  });

  it("resolves sister kinship + entity alias on handoff", async () => {
    const line =
      "Remember to send my sister $300 dollars for her birthday, also Canva card 1540 x 1750";
    const res = await ingestArbiterDelta(userId, {
      app: "Notes",
      activeLine: line,
    });
    assert.equal(res.surfaced, true);
    if (!res.surfaced) return;
    const arb = readLoopArbiter(res.loop.evidence);
    assert.equal(arb?.recipient, "Sister");
    assert.ok(arb?.captureBundleKey);
    const task = await prisma.loop.findFirst({
      where: {
        userId,
        source: ARBITER_SOURCE,
        objectType: "task",
        sourceRef: { startsWith: "bundle-" },
      },
      orderBy: { updatedAt: "desc" },
    });
    assert.ok(task);
    const taskArb = readLoopArbiter(JSON.parse(task!.evidenceJson ?? "{}"));
    assert.equal(taskArb?.captureBundleKey, arb?.captureBundleKey);
    assert.equal(taskArb?.actionType, "reminder_task");
  });

  it("buffers non-imperative line when heuristic passes", async () => {
    const res = await ingestArbiterDelta(userId, {
      app: "Notes",
      activeLine: "groceries and errands tomorrow",
    });
    assert.equal(res.surfaced, false);
    assert.equal(res.buffered, true);
  });
});