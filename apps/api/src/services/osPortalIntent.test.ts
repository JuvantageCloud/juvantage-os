import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  hostBrand,
  looksLikeConfirmationPath,
  looksLikeConfirmationText,
  matchPortalIntent,
  pickPortalDwellCandidate,
  scorePortalIntent,
} from "@juvantage/shared";

describe("generic portal intent (no vendor list)", () => {
  it("matches Udemy practice-exam course pages (path + title)", () => {
    const m = matchPortalIntent(
      "https://www.udemy.com/course/hashicorp-certified-terraform-associate-practice-exams/",
      "Terraform Infra Engineer Professional 002 - Practice Exams | Udemy",
    );
    assert.ok(m, "Udemy exam courses should surface under strict gate");
    assert.equal(m!.source, "generic");
  });

  it("matches a brand-new domain on registration tokens", () => {
    const m = matchPortalIntent(
      "https://brandnewexam.io/exam/register",
      "Register for the Kubernetes Associate exam",
    );
    assert.ok(m);
    assert.equal(m!.source, "generic");
    assert.equal(m!.vendorId, "generic");
    assert.equal(m!.brand, "brandnewexam");
    assert.ok(m!.routerConf >= 0.6 && m!.routerConf <= 0.8);
    assert.match(m!.vendorLabel, /Kubernetes/);
  });

  it("matches a booking flow from path + title", () => {
    const m = matchPortalIntent("https://tablesoon.example.org/booking/step-2", "Booking — Table for 2");
    assert.ok(m);
  });

  it("does not match plain pages, docs, or example.com", () => {
    assert.equal(matchPortalIntent("https://example.com/", "Example Domain"), null);
    assert.equal(matchPortalIntent("https://news.ycombinator.com/item?id=1", "Hacker News"), null);
    assert.equal(
      matchPortalIntent("https://docs.foo.dev/register-client", "Register a client — docs"),
      null,
    );
  });

  it("does not treat 'example' as 'exam'", () => {
    const s = scorePortalIntent("https://example.com/exampleshop", "Example");
    assert.equal(s.tokens.length, 0);
  });

  it("unknown sites need path AND title to agree (title-only or path-only never surfaces)", () => {
    // title only
    assert.equal(
      matchPortalIntent("https://somesite.com/home", "Register for our exam certification"),
      null,
    );
    // path only
    assert.equal(matchPortalIntent("https://somesite.com/exam/register", "Welcome"), null);
    // host + title only
    assert.equal(
      matchPortalIntent("https://exam.somesite.com/home", "Exam registration"),
      null,
    );
    // both -> surfaces
    assert.ok(matchPortalIntent("https://somesite.com/exam/register", "Exam registration"));
  });

  it("known vendors and user-watched sites skip the strict gate", () => {
    assert.ok(matchPortalIntent("https://app.certiverse.com/", "Welcome"));
    assert.ok(
      matchPortalIntent("https://plain-site.dev/welcome", "Welcome", { watchHosts: ["plain-site.dev"] }),
    );
  });

  it("a single weak signal is not enough", () => {
    assert.equal(matchPortalIntent("https://somesite.com/home", "Schedule"), null);
  });

  it("privacy blocklist wins over everything, including user watch", () => {
    assert.equal(
      matchPortalIntent("https://chase.com/checkout/register", "Register", {
        watchHosts: ["chase.com"],
      }),
      null,
    );
    assert.equal(matchPortalIntent("https://vault.bitwarden.com/register", "Register account"), null);
    assert.equal(matchPortalIntent("http://localhost:5173/register", "Register"), null);
  });

  it("user never suppresses, user watch forces a match", () => {
    const url = "https://brandnewexam.io/exam/register";
    assert.equal(
      matchPortalIntent(url, "Register for exam", { neverHosts: ["brandnewexam.io"] }),
      null,
    );
    const w = matchPortalIntent("https://plain-site.dev/welcome", "Welcome", {
      watchHosts: ["plain-site.dev"],
    });
    assert.ok(w);
    assert.equal(w!.source, "user");
  });

  it("shipped vendors still win with higher confidence", () => {
    const m = matchPortalIntent("https://success.certiverse.com/hc/en-us", "Certiverse Help Center");
    assert.ok(m);
    assert.equal(m!.source, "vendor");
    assert.equal(m!.vendorId, "certiverse");
  });

  it("derives host brand", () => {
    assert.equal(hostBrand("success.certiverse.com"), "certiverse");
    assert.equal(hostBrand("www.foo.co.uk"), "foo");
    assert.equal(hostBrand("aws.training"), "aws");
  });

  it("dwell candidate works on unseen domains and honors never", () => {
    const now = Date.now();
    const events = [
      { url: "https://brandnewexam.io/exam/register", title: "Register for exam", recordedAtMs: now - 60_000 },
      { url: "https://brandnewexam.io/exam/register", title: "Register for exam", recordedAtMs: now - 5_000 },
    ];
    const c = pickPortalDwellCandidate(events, 30, now);
    assert.ok(c);
    assert.equal(c!.sourceRef, "watch:generic:brandnewexam.io/exam/register");
    assert.equal(pickPortalDwellCandidate(events, 30, now, { neverHosts: ["brandnewexam.io"] }), null);
  });
});

describe("confirmation detectors", () => {
  it("path-only confirmation, not host", () => {
    assert.equal(looksLikeConfirmationPath("https://x.com/registration/confirmed"), true);
    assert.equal(looksLikeConfirmationPath("https://x.com/checkout/thank-you"), true);
    assert.equal(looksLikeConfirmationPath("https://success.certiverse.com/hc/en-us"), false);
  });

  it("confirmation text", () => {
    assert.equal(looksLikeConfirmationText("Your exam registration is confirmed"), true);
    assert.equal(looksLikeConfirmationText("Weekly newsletter from the team"), false);
  });
});
