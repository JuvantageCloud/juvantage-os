import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyIntentSurface,
  intentSurfacingThreshold,
  parseIntentExtractJson,
  passesArbiterHeuristicGate,
  type IntentExtract,
} from "./intentExtract.js";

const taskIntent: IntentExtract = {
  is_actionable: true,
  action_type: "reminder_task",
  confidence: 0.9,
  title: "Finish Canva card",
};

describe("intentExtract", () => {
  it("heuristic gate rejects url-only and past tense", () => {
    assert.equal(passesArbiterHeuristicGate("https://zillow.com/x").ok, false);
    assert.equal(passesArbiterHeuristicGate("already sent sister the money").ok, false);
    assert.equal(passesArbiterHeuristicGate("Finish Canva card 1540x1750 for sister").ok, true);
  });

  it("parses structured JSON", () => {
    const j = parseIntentExtractJson(
      `{"is_actionable":true,"action_type":"reminder_task","confidence":0.88,"title":"Finish Canva card","draft_payload":"Size 1540x1750"}`,
    );
    assert.ok(j);
    assert.equal(j!.action_type, "reminder_task");
    assert.equal(intentSurfacingThreshold(0.88, "reminder_task"), true);
  });

  it("classifyIntentSurface routes task vs handoff vs buffer", () => {
    assert.equal(classifyIntentSurface(taskIntent), "task");
    assert.equal(
      classifyIntentSurface({
        is_actionable: true,
        action_type: "send_message",
        confidence: 0.9,
        title: "Pay sister",
        entities: { recipient: "Sister" },
      }),
      "handoff",
    );
    assert.equal(
      classifyIntentSurface({
        is_actionable: true,
        action_type: "send_message",
        confidence: 0.9,
        title: "Pay someone",
        entities: {},
      }),
      "buffer",
    );
  });
});