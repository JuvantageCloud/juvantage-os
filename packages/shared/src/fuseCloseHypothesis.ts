import { readLoopArbiter } from "./loopArbiter.js";
import { parseMailEvidence } from "./modality.js";

type LoopHypothesisInput = {
  source: string | null;
  kind?: string;
  title: string;
  summary?: string | null;
  evidence?: unknown;
  proposal?: { rationale?: string | null } | null;
};

/** Fuse-backed one-liner for Close surface (arbiter → mail thread → proposal rationale). */
export function fuseCloseHypothesis(loop: LoopHypothesisInput): string | null {
  const arb = readLoopArbiter(loop.evidence);
  if (arb?.hypothesis?.trim()) return arb.hypothesis.trim();

  if (loop.source === "gmail" || loop.kind === "reply_owed") {
    const mail = parseMailEvidence(loop.evidence);
    const topic = loop.title.replace(/^Re:\s*/i, "").trim() || "this thread";
    const fromRaw = mail?.fromAddr?.replace(/<[^>]+>/g, "").trim() ?? "";
    const fromShort = fromRaw.split(/\s+/)[0] || "them";
    const age =
      mail?.ageHours != null && mail.ageHours >= 1
        ? `${Math.round(mail.ageHours)}h on the thread`
        : null;
    if (loop.summary?.trim()) {
      const tail = age ? ` · ${age}` : "";
      return `Still open because: ${loop.summary.trim().slice(0, 140)}${tail}`;
    }
    return `Reply owed on “${topic.slice(0, 80)}” — ${fromShort} is waiting${age ? ` (${age})` : ""}.`;
  }

  const rationale = loop.proposal?.rationale?.trim();
  if (rationale && !rationale.includes("template only")) return rationale;
  return rationale ?? null;
}