import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fuseCloseHypothesis } from "./fuseCloseHypothesis.js";

describe("fuseCloseHypothesis", () => {
  it("prefers arbiter hypothesis", () => {
    const line = fuseCloseHypothesis({
      source: "arbiter",
      title: "X",
      evidence: { arbiter: { hypothesis: "Because Mom needs the transfer." } },
    });
    assert.equal(line, "Because Mom needs the transfer.");
  });

  it("builds mail because line from summary and age", () => {
    const line = fuseCloseHypothesis({
      source: "gmail",
      kind: "reply_owed",
      title: "Re: Budget",
      summary: "John asked for your sign-off",
      evidence: { fromAddr: "Alex Kim <alex@co.com>", ageHours: 26 },
    });
    assert.ok(line?.includes("Still open because"));
    assert.ok(line?.includes("26h"));
  });
});