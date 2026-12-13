/** Host staging for handoff_assist execute results (Messages / Mail). */
export type HandoffAssistResult = {
  mode?: string;
  url?: string;
  channel?: string;
  draftBody?: string;
  recipient?: string | null;
};

export type HandoffRecipientResolve = {
  ok: boolean;
  resolved?: boolean;
  displayName?: string;
  phoneE164?: string;
  source?: string;
};

export function isHandoffAssistResult(
  r: unknown,
): r is HandoffAssistResult & { mode: "handoff_assist" } {
  return Boolean(r && typeof r === "object" && (r as { mode?: string }).mode === "handoff_assist");
}

function smsBodyFromUrl(url: string): string | null {
  const m = url.match(/[?&]body=([^&]*)/i);
  if (!m?.[1]) return null;
  try {
    return decodeURIComponent(m[1].replace(/\+/g, " "));
  } catch {
    return m[1];
  }
}

/** Prefer phone from Contacts when Mac host resolves the recipient token. */
export async function enrichHandoffUrl(r: HandoffAssistResult): Promise<string | null> {
  const url = r.url?.trim();
  if (!url) return null;
  const channel = (r.channel ?? "").toLowerCase();
  const isSms = url.startsWith("sms:") || channel === "messages";
  if (!isSms || !r.recipient?.trim()) return url;

  const resolve = window.juvantageOs?.resolveHandoffRecipient;
  if (!resolve) return url;

  const hit = await resolve(r.recipient.trim());
  if (!hit?.ok || !hit.phoneE164) return url;

  const body =
    r.draftBody?.trim() ||
    smsBodyFromUrl(url) ||
    "";
  const encoded = encodeURIComponent(body.slice(0, 1800));
  const phone = hit.phoneE164.replace(/[^\d+]/g, "");
  return `sms:${phone}&body=${encoded}`;
}

export async function stageHandoffAssist(
  r: HandoffAssistResult,
): Promise<{ opened: boolean }> {
  const url = (await enrichHandoffUrl(r))?.trim();
  if (!url) return { opened: false };
  let opened = false;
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