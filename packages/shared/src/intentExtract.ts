import { z } from "zod";

/** Action primitives the Brain can execute or stage today (extend as connectors ship). */
export const IntentActionTypeSchema = z.enum([
  "send_message",
  "send_email",
  "calendar_event",
  "reminder_task",
  "research_lookup",
  "none",
]);
export type IntentActionType = z.infer<typeof IntentActionTypeSchema>;

export const IntentEntitiesSchema = z
  .object({
    recipient: z.string().max(80).nullable().optional(),
    amount: z.string().max(40).nullable().optional(),
    due_hint: z.string().max(120).nullable().optional(),
    topic: z.string().max(200).nullable().optional(),
  })
  .partial();

export const IntentExtractSchema = z.object({
  is_actionable: z.boolean(),
  action_type: IntentActionTypeSchema,
  confidence: z.number().min(0).max(1),
  title: z.string().max(200),
  target_app: z.string().max(80).optional(),
  entities: IntentEntitiesSchema.optional(),
  draft_payload: z.string().max(4000).optional(),
  missing_info: z.array(z.string().max(120)).max(8).optional(),
  hypothesis: z.string().max(400).optional(),
  category: z.string().max(80).optional(),
});

export type IntentExtract = z.infer<typeof IntentExtractSchema>;

const PAST_OR_DONE =
  /\b(sent|messaged|texted|emailed|called|finished|done|completed|already|yesterday)\b/i;

/** Tier-1 gate before LLM — reject obvious junk only (not “must look like send/text”). */
export function passesArbiterHeuristicGate(raw: string): { ok: true } | { ok: false; reason: string } {
  const text = raw.replace(/\s+/g, " ").trim();
  if (text.length < 10) return { ok: false, reason: "too_short" };
  if (text.length > 4000) return { ok: false, reason: "too_long" };
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const nonUrl = lines.filter((l) => !/^https?:\/\//i.test(l));
  if (nonUrl.length === 0) return { ok: false, reason: "url_only" };
  const probe = nonUrl.join(" ").slice(0, 600);
  if (PAST_OR_DONE.test(probe)) return { ok: false, reason: "past_tense_or_done" };
  if (/^-\s*\[[xX]\]/.test(probe)) return { ok: false, reason: "completed_checkbox" };
  return { ok: true };
}

export function parseIntentExtractJson(raw: string): IntentExtract | null {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = IntentExtractSchema.safeParse(JSON.parse(match[0]!));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function intentSurfacingThreshold(confidence: number, actionType: IntentActionType): boolean {
  if (!actionType || actionType === "none") return false;
  if (actionType === "reminder_task" || actionType === "research_lookup") return confidence >= 0.8;
  return confidence >= 0.75;
}

/** Pure routing for ingest — testable without LLM. */
export function classifyIntentSurface(
  intent: IntentExtract,
): "handoff" | "task" | "buffer" {
  if (
    !intent.is_actionable ||
    !intentSurfacingThreshold(intent.confidence, intent.action_type)
  ) {
    return "buffer";
  }
  if (intent.action_type === "send_message" || intent.action_type === "send_email") {
    return intent.entities?.recipient?.trim() ? "handoff" : "buffer";
  }
  if (intent.action_type === "reminder_task") return "task";
  return "buffer";
}