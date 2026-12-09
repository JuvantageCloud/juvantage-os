import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loopArbiterUiPhase, loopArbiterVerifyLine } from "./loopArbiter.js";

describe("loopArbiter verify line", () => {
  it("shows manual verify stamp when done", () => {
    const loop = {
      status: "done" as const,
      evidence: {
        arbiter: {
          captureLine: "- [ ] text Kayode",
          handoffPhase: "verified",
          verifiedVia: "manual",
          verifiedAt: "2025-12-09T12:00:00.000Z",
        },
      },
      proposal: null,
    };
    assert.equal(loopArbiterUiPhase(loop), "verified");
    const line = loopArbiterVerifyLine(loop);
    assert.ok(line?.startsWith("Verified (manual)"));
  });
});