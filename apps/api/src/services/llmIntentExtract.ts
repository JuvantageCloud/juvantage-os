import Anthropic from "@anthropic-ai/sdk";
import { createHash } from "node:crypto";
import {
  type IntentExtract,
  parseIntentExtractJson,
} from "@juvantage/shared";
import { arbiterLlmIntentEnabled, env, hasLiveLlm } from "../lib/env.js";

const DEDUPE_MS = 5 * 60_000;
const recentByUser = new Map<string, number>();

function dedupeKey(userId: string, text: string): string {
  const h = createHash("sha256").update(text.trim().slice(0, 500)).digest("hex").slice(0, 20);
  return `${userId}:${h}`;
}

function recentlyEvaluated(userId: string, text: string): boolean {
  const key = dedupeKey(userId, text);
  const at = recentByUser.get(key);
  if (at != null && Date.now() - at < DEDUPE_MS) return true;
  recentByUser.set(key, Date.now());
  return false;
}

export function resetIntentExtractDedupeForTests() {
  recentByUser.clear();
}

export async function llmExtractIntent(
  userId: string,
  input: {
    text: string;
    app: string;
    windowTitle?: string | null;
    rulesReason?: string;
  },
): Promise<IntentExtract | null> {
  if (!arbiterLlmIntentEnabled()) return null;
  if (recentlyEvaluated(userId, input.text)) return null;

  const snippet = input.text.trim().slice(0, 1800);
  const context = [
    `App: ${input.app}`,
    input.windowTitle ? `Window: ${input.windowTitle}` : null,
    input.rulesReason ? `Rules pass failed: ${input.rulesReason}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  try {
    if (env.llmProvider === "anthropic" && env.anthropicApiKey) {
      const client = new Anthropic({ apiKey: env.anthropicApiKey });
      const res = await client.messages.create({
        model: env.llmModel,
        max_tokens: 700,
        messages: [
          {
            role: "user",
            content: `You extract actionable obligations from notes/mail snippets for a personal OS.
Return ONLY JSON matching this shape (no markdown):
{"is_actionable":boolean,"action_type":"send_message"|"send_email"|"calendar_event"|"reminder_task"|"research_lookup"|"none","confidence":0-1,"title":"short headline","target_app":"Messages"|"Mail"|"Notes"|"","entities":{"recipient":null,"amount":null,"due_hint":null,"topic":null},"draft_payload":"optional draft text","missing_info":[],"hypothesis":"one sentence why this matters","category":"e.g. housing_research"}

Prefer send_message/send_email when the user owes a person something. Use reminder_task for design/todo work without a message recipient. Use research_lookup for bookmark/link research. Use none for fluff.

${context}

Text:
${snippet}`,
          },
        ],
      });
      const text = res.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("");
      return parseIntentExtractJson(text);
    }
  } catch (err) {
    console.warn("[llmIntentExtract]", err);
  }
  return null;
}

export function llmIntentExtractAvailable(): boolean {
  return hasLiveLlm() && env.arbiterLlmIntent;
}