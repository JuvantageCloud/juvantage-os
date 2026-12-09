/** Host staging for handoff_assist execute results (Messages / Mail). */
export type HandoffAssistResult = {
  mode?: string;
  url?: string;
  channel?: string;
  draftBody?: string;
  recipient?: string | null;
};

export function isHandoffAssistResult(
  r: unknown,
): r is HandoffAssistResult & { mode: "handoff_assist" } {
  return Boolean(r && typeof r === "object" && (r as { mode?: string }).mode === "handoff_assist");
}

export async function stageHandoffAssist(
  r: HandoffAssistResult,
): Promise<{ opened: boolean }> {
  let opened = false;
  const url = r.url?.trim();
  if (!url) return { opened: false };
  if (window.juvantageOs?.openExternal) {
    opened = (await window.juvantageOs.openExternal(url)).ok;
  } else if (/^https?:\/\//i.test(url)) {
    window.open(url, "_blank", "noopener,noreferrer");
    opened = true;
  } else if (/^(sms|mailto):/i.test(url)) {
    window.location.href = url;
    opened = true;
  }
  return { opened };
}