import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  arbiterCaptureBundleKey,
  companionReminderFromCapture,
} from "./companionCapture.js";

describe("companionReminderFromCapture", () => {
  it("detects Canva dimensions in sister note", () => {
    const line =
      "Remember to send my sister $300 for birthday, create Canva card 1540 x 1750";
    const c = companionReminderFromCapture(line);
    assert.ok(c);
    assert.match(c!.title, /1540/);
    assert.match(c!.hypothesis, /card/i);
  });

  it("returns null for Kayode-only line", () => {
    const c = companionReminderFromCapture("- [ ] text Kayode about the fix");
    assert.equal(c, null);
  });
});

describe("arbiterCaptureBundleKey", () => {
  it("is stable for same blob", () => {
    const a = arbiterCaptureBundleKey("hello\nworld");
    const b = arbiterCaptureBundleKey("hello\nworld");
    assert.equal(a, b);
  });
});