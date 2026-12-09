import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  pickPortalDwellCandidate,
  portalDwellSeconds,
  portalWatchSourceRef,
} from "@juvantage/shared";

describe("portalWatchSourceRef", () => {
  it("dedupes by host and path", () => {
    const ref = portalWatchSourceRef(
      "certiverse",
      "https://app.certiverse.com/exam/register",
    );
    assert.equal(ref, "watch:certiverse:app.certiverse.com/exam/register");
  });
});

describe("pickPortalDwellCandidate", () => {
  const url = "https://app.certiverse.com/exam/register";
  const dwell = portalDwellSeconds();

  it("returns null before dwell threshold", () => {
    const now = Date.now();
    const candidate = pickPortalDwellCandidate(
      [{ url, title: "Terraform", recordedAtMs: now - (dwell - 5) * 1000 }],
      dwell,
      now,
    );
    assert.equal(candidate, null);
  });

  it("surfaces after dwell with form match", () => {
    const now = Date.now();
    const first = now - dwell * 1000 - 1000;
    const candidate = pickPortalDwellCandidate(
      [
        { url, title: "Terraform Associate", recordedAtMs: first },
        { url, title: "Terraform Associate", recordedAtMs: now - 5000 },
      ],
      dwell,
      now,
    );
    assert.ok(candidate);
    assert.equal(candidate!.match.vendorId, "certiverse");
    assert.equal(candidate!.sourceRef, portalWatchSourceRef("certiverse", url));
    assert.ok(candidate!.dwellMs >= dwell * 1000);
  });
});