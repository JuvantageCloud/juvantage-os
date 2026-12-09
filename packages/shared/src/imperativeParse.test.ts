import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseBestImperativeLine, parseImperativeLine } from "./imperativeParse.js";

describe("parseImperativeLine", () => {
  it("parses Kayode checkbox line", () => {
    const r = parseImperativeLine(
      "- [ ] text Kayode to check on the local event arbiter fix",
    );
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.recipient, "Kayode");
    assert.equal(r.channel, "Messages");
    assert.match(r.headline, /Kayode/);
  });

  it("rejects past tense", () => {
    const r = parseImperativeLine("- [ ] I messaged Kayode yesterday about the fix");
    assert.equal(r.ok, false);
  });

  it("rejects bare notes without verb", () => {
    const r = parseImperativeLine("- [ ] remember to buy milk");
    assert.equal(r.ok, false);
  });

  it("parses remember-to-send family line", () => {
    const r = parseImperativeLine(
      "Remember to send my sister $300 for her birthday, then also I wanted to create a Canva birthday card",
    );
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.recipient, "Sister");
    assert.equal(r.channel, "Messages");
  });

  it("parses sister line when zillow urls are below in note", () => {
    const r = parseBestImperativeLine(
      "Remember to send my sister $300 for her birthday\nhttps://www.zillow.com/homedetails/foo\nZillow is the best",
    );
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.recipient, "Sister");
  });

  it("parses email imperative", () => {
    const r = parseImperativeLine("email Sarah the updated roadmap before Friday");
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.channel, "Mail");
    assert.equal(r.recipient, "Sarah");
  });
});