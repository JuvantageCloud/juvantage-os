import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { matchWatchedVendor } from "@juvantage/shared";
import { sanitizeUrl } from "../lib/sanitizeUrl.js";

describe("matchWatchedVendor", () => {
  it("matches certiverse host and path", () => {
    const m = matchWatchedVendor(
      "https://app.certiverse.com/exam/register",
      "Terraform Associate",
    );
    assert.ok(m);
    assert.equal(m!.vendorId, "certiverse");
    assert.ok(m!.routerConf >= 0.9);
    assert.equal(m!.objectType, "form");
  });

  it("matches certiverse marketing homepage", () => {
    const m = matchWatchedVendor("https://certiverse.com/", "Certiverse");
    assert.ok(m);
    assert.equal(m!.vendorId, "certiverse");
  });

  it("matches success help center paths", () => {
    const m = matchWatchedVendor("https://success.certiverse.com/hc/en-us", "How can we help?");
    assert.ok(m);
    assert.equal(m!.vendorId, "certiverse");
  });

  it("matches aws.training without path hint requirement", () => {
    const m = matchWatchedVendor("https://aws.training/certification", null);
    assert.ok(m);
    assert.equal(m!.vendorId, "aws_training");
  });

  it("rejects unrelated hosts", () => {
    assert.equal(matchWatchedVendor("https://example.com/exam", null), null);
  });

  it("requires hashicorp certification path", () => {
    assert.equal(matchWatchedVendor("https://www.hashicorp.com/blog", null), null);
    const m = matchWatchedVendor(
      "https://developer.hashicorp.com/certification/terraform-associate",
      "Study",
    );
    assert.ok(m);
    assert.equal(m!.vendorId, "hashicorp_cert");
  });
});

describe("sanitizeUrl", () => {
  it("strips query and hash", () => {
    const out = sanitizeUrl("https://certiverse.com/exam/1?token=secret&x=1#pay");
    assert.equal(out, "https://certiverse.com/exam/1");
  });
});