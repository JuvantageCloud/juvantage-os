import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyRecipientResolution, resolveRecipientEntity } from "./entityResolve.js";

describe("resolveRecipientEntity", () => {
  it("titles unknown names", () => {
    const r = resolveRecipientEntity("kayode");
    assert.equal(r?.messagesTo, "Kayode");
    assert.equal(r?.contactLabel, "Kayode");
    assert.equal(r?.entityKey, "kayode");
  });

  it("keeps Sister kinship label", () => {
    const r = resolveRecipientEntity("Sister");
    assert.equal(r?.messagesTo, "Sister");
    assert.equal(r?.contactLabel, null);
  });

  it("enriches arbiter evidence", () => {
    const out = applyRecipientResolution({
      recipient: "sarah",
      channel: "Messages",
    });
    assert.equal(out.recipient, "Sarah");
    assert.equal((out as { contactLabel?: string }).contactLabel, "Sarah Chen");
  });
});