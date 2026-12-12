import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  loopArbiterUiPhase,
  loopArbiterVerifyLine,
  newestOpenArbiterLoopId,
} from "./loopArbiter.js";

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

describe("newestOpenArbiterLoopId", () => {
  it("picks latest updated arbiter loop", () => {
    const id = newestOpenArbiterLoopId([
      {
        id: "a",
        source: "arbiter",
        status: "proposed",
        updatedAt: "2025-12-09T10:00:00.000Z",
      },
      {
        id: "b",
        source: "arbiter",
        status: "open",
        updatedAt: "2025-12-09T12:00:00.000Z",
      },
      {
        id: "c",
        source: "gmail",
        status: "open",
        updatedAt: "2025-12-09T13:00:00.000Z",
      },
    ]);
    assert.equal(id, "b");
  });
});