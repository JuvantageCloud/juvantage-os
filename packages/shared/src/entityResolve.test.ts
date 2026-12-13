import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyRecipientResolution, resolveRecipientEntity } from "./entityResolve.js";

describe("resolveRecipientEntity", () => {
  it("title-cases names without a config table", () => {
    const r = resolveRecipientEntity("kayode");
    assert.equal(r?.messagesTo, "Kayode");
    assert.equal(r?.contactLabel, null);
    assert.equal(r?.entityKey, null);
  });

  it("keeps Sister kinship label", () => {
    const r = resolveRecipientEntity("Sister");
    assert.equal(r?.messagesTo, "Sister");
    assert.equal(r?.contactLabel, null);
  });

  it("does not invent contactLabel from repo config", () => {
    const out = applyRecipientResolution({
      recipient: "sarah",
      channel: "Messages",
    });
    assert.equal(out.recipient, "Sarah");
    assert.equal((out as { contactLabel?: string }).contactLabel, undefined);
  });
});