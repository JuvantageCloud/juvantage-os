import { createHash } from "node:crypto";

/** Groups arbiter loops from one Notes pull / paste blob. */
export function arbiterCaptureBundleKey(raw: string): string {
  const norm = raw.replace(/\r\n/g, "\n").trim().toLowerCase().replace(/\s+/g, " ");
  const h = createHash("sha256").update(norm.slice(0, 400)).digest("hex");
  return `cap-${h.slice(0, 20)}`;
}

export type CompanionReminder = {
  title: string;
  body: string;
  hypothesis: string;
};

/**
 * Rules companion when handoff line also mentions design work (founder sister fixture).
 */
export function companionReminderFromCapture(raw: string): CompanionReminder | null {
  const blob = raw.replace(/\r\n/g, "\n").trim();
  if (blob.length < 20) return null;
  const lower = blob.toLowerCase();
  const hasCanva = /\bcanva\b/.test(lower);
  const dim = blob.match(/(\d{3,4})\s*[x×]\s*(\d{3,4})/i);
  const hasCard = /\bbirthday\s+card\b/i.test(blob) || /\bcard\b/i.test(lower);
  if (!hasCanva && !(hasCard && dim)) return null;

  const size = dim ? `${dim[1]}×${dim[2]}` : null;
  const title = size ? `Canva card · ${size}` : "Canva design task";
  const hypothesis = size
    ? `You also wanted a personalized card at ${size} — separate from sending money.`
    : "You also mentioned a Canva design — separate from the message handoff.";

  const body =
    blob.length > 500
      ? `${blob.slice(0, 480)}…`
      : blob;

  return { title, body, hypothesis };
}

export function readCaptureBundleKey(evidence: unknown): string | null {
  if (!evidence || typeof evidence !== "object") return null;
  const arb = (evidence as { arbiter?: { captureBundleKey?: string } }).arbiter;
  const key = arb?.captureBundleKey;
  return typeof key === "string" && key.length > 4 ? key : null;
}