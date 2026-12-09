/**
 * Rules-first parse for Notes-style imperative lines (checkbox + verb patterns).
 * No LLM — suppress ambiguous and past-tense false positives.
 */

export type ImperativeParseOk = {
  ok: true;
  captureLine: string;
  headline: string;
  summary: string;
  recipient: string | null;
  channel: "Messages" | "Mail";
  confidence: number;
};

export type ImperativeParseResult = ImperativeParseOk | { ok: false; reason: string };

const PAST_OR_DONE =
  /\b(sent|messaged|texted|emailed|called|finished|done|completed|already|yesterday)\b/i;

const CHECKBOX = /^[-*]\s*\[[\sxX]?\]\s*(.+)$/;

const MAIL_VERB = /^(?:email|mail|e-mail)\b/i;
const MSG_VERB =
  /^(?:text|message|msg|dm|ping|remind|tell|ask|call)\b/i;
const REMEMBER_SEND = /^remember\s+to\s+send\b/i;
const SEND_COMMITMENT =
  /\b(send|pay|transfer|venmo|zelle)\b.*(\$|\bmy\s+(sister|brother|mom|mother|dad|father)\b|birthday)/i;

const RELATION =
  /\b(?:my\s+)?(sister|brother|mom|mother|dad|father|wife|husband|partner)\b/i;

/** Pull recipient name token after leading verb phrase. */
function recipientFromBody(body: string): string | null {
  const stripped = body
    .replace(/^(?:please|pls)\s+/i, "")
    .replace(CHECKBOX, "$1")
    .trim();
  const m = stripped.match(
    /^(?:text|message|msg|dm|ping|remind|tell|ask|call|email|mail|e-mail)\s+([A-Za-z][A-Za-z'-]{1,32})/i,
  );
  if (m?.[1] && !/^(me|him|her|them|us|the|a|an)$/i.test(m[1])) {
    return m[1].charAt(0).toUpperCase() + m[1].slice(1);
  }
  const rel = stripped.match(RELATION);
  if (rel?.[1]) {
    const word = rel[1].toLowerCase();
    if (word === "mom" || word === "mother") return "Mom";
    if (word === "dad" || word === "father") return "Dad";
    return word.charAt(0).toUpperCase() + word.slice(1);
  }
  return null;
}

function summaryFromBody(body: string, recipient: string | null): string {
  const t = body.trim();
  if (!recipient) return t.slice(0, 200);
  const re = new RegExp(
    `^(?:[-*]\\s*\\[[\\sxX]?\\]\\s*)?(?:please\\s+)?(?:text|message|msg|dm|ping|remind|tell|ask|call|email|mail|e-mail)\\s+${recipient}\\s*(?:to\\s+)?`,
    "i",
  );
  const rest = t.replace(re, "").replace(/^[:—-]\s*/, "").trim();
  if (rest.length >= 8) return rest.slice(0, 200);
  return `Follow up with ${recipient}.`.slice(0, 200);
}

export function parseImperativeLine(rawLine: string): ImperativeParseResult {
  const line = rawLine.replace(/\s+/g, " ").trim();
  if (line.length < 12) return { ok: false, reason: "too_short" };
  if (line.length > 600) return { ok: false, reason: "too_long" };

  const checkbox = CHECKBOX.exec(line);
  const body = (checkbox?.[1] ?? line).trim();

  if (PAST_OR_DONE.test(body)) return { ok: false, reason: "past_tense_or_done" };

  const hasCheckbox = Boolean(checkbox);
  const hasMail = MAIL_VERB.test(body);
  const hasMsg = MSG_VERB.test(body);
  const hasRememberSend = REMEMBER_SEND.test(body);
  const hasSendCommitment = SEND_COMMITMENT.test(body);
  if (!hasCheckbox && !hasMail && !hasMsg && !hasRememberSend && !hasSendCommitment) {
    return { ok: false, reason: "no_imperative_marker" };
  }

  const recipient = recipientFromBody(body);
  if (!recipient) return { ok: false, reason: "no_recipient" };

  const channel: "Messages" | "Mail" = hasMail ? "Mail" : "Messages";
  const headline =
    channel === "Mail" ? `Email ${recipient}` : `Message ${recipient}`;
  const summary = summaryFromBody(body, recipient);

  let confidence = 0.72;
  if (hasCheckbox) confidence += 0.12;
  if (body.length >= 24) confidence += 0.06;
  if (/to\s+[a-z]/i.test(body)) confidence += 0.04;
  confidence = Math.min(0.98, confidence);

  return {
    ok: true,
    captureLine: line,
    headline,
    summary,
    recipient,
    channel,
    confidence,
  };
}

/** Normalize line for stable dedupe keys. */
export function imperativeLineKey(line: string): string {
  return line.replace(/\s+/g, " ").trim().toLowerCase().slice(0, 180);
}

/** Try each non-empty line (bottom-up), then whole blob — skips URL-only junk lines. */
export function parseBestImperativeLine(raw: string): ImperativeParseResult {
  const blob = raw.replace(/\r\n/g, "\n").trim();
  if (!blob) return { ok: false, reason: "empty" };
  const lines = blob
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length >= 12 && !/^https?:\/\//i.test(l));
  for (let i = lines.length - 1; i >= 0; i--) {
    const r = parseImperativeLine(lines[i]!);
    if (r.ok) return r;
  }
  return parseImperativeLine(blob.slice(0, 600));
}