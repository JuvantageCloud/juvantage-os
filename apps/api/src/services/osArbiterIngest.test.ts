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

  it("buffers non-imperative line when heuristic passes", async () => {
    const res = await ingestArbiterDelta(userId, {
      app: "Notes",
      activeLine: "groceries and errands tomorrow",
    });
    assert.equal(res.surfaced, false);
    assert.equal(res.buffered, true);
  });
});