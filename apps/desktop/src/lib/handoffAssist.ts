/** Host staging for handoff_assist execute results (Messages / Mail). */
export type HandoffAssistResult = {
  mode?: string;
  url?: string;
  channel?: string;
  draftBody?: string;
  recipient?: string | null;
};

export type HandoffCandidate = {
  displayName: string;
  phoneE164: string;
  score?: number;
  source?: string;
};

export type HandoffRecipientResolve = {
  ok: boolean;
  resolved?: boolean;
  ambiguous?: boolean;
  displayName?: string;
  phoneE164?: string;
  source?: string;
  candidates?: HandoffCandidate[];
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

export async function lookupHandoffRecipient(
  query: string,
): Promise<HandoffRecipientResolve | null> {
  const resolve = window.juvantageOs?.resolveHandoffRecipient;
  if (!resolve) return null;
  return resolve(query.trim());
}

export function buildSmsHandoffUrl(
  r: HandoffAssistResult,
  phoneE164: string,
): string {
  const body =
    r.draftBody?.trim() ||
    (r.url ? smsBodyFromUrl(r.url) : null) ||
    "";
  const encoded = encodeURIComponent(body.slice(0, 1800));
  const phone = phoneE164.replace(/[^\d+]/g, "");
  return `sms:${phone}&body=${encoded}`;
}

/** Prefer phone from Contacts when Mac host resolves the recipient token. */
export async function enrichHandoffUrl(
  r: HandoffAssistResult,
  opts?: { phoneE164?: string },
): Promise<string | null> {
  const url = r.url?.trim();
  if (!url) return null;
  const channel = (r.channel ?? "").toLowerCase();
  const isSms = url.startsWith("sms:") || channel === "messages";
  if (!isSms || !r.recipient?.trim()) return url;

  if (opts?.phoneE164) {
    return buildSmsHandoffUrl(r, opts.phoneE164);
  }

  const hit = await lookupHandoffRecipient(r.recipient);
  if (!hit?.ok) return url;
  if (hit.ambiguous && hit.candidates?.length) return null;
  if (hit.phoneE164) return buildSmsHandoffUrl(r, hit.phoneE164);
  return url;
}

export type HandoffStagePrep =
  | { ready: true; url: string }
  | { ready: false; needPick: HandoffCandidate[]; query: string; result: HandoffAssistResult };

export async function prepareHandoffStage(
  r: HandoffAssistResult,
): Promise<HandoffStagePrep | null> {
  const url = r.url?.trim();
  if (!url) return null;
  const channel = (r.channel ?? "").toLowerCase();
  const isSms = url.startsWith("sms:") || channel === "messages";
  if (!isSms || !r.recipient?.trim()) return { ready: true, url };

  const hit = await lookupHandoffRecipient(r.recipient);
  if (!hit?.ok) return { ready: true, url };
  if (hit.ambiguous && hit.candidates && hit.candidates.length > 1) {
    return {
      ready: false,
      needPick: hit.candidates,
      query: r.recipient.trim(),
      result: r,
    };
  }
  if (hit.phoneE164) {
    return { ready: true, url: buildSmsHandoffUrl(r, hit.phoneE164) };
  }
  return { ready: true, url };
}

export async function openHandoffUrl(url: string): Promise<boolean> {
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
  return opened;
}

export async function stageHandoffAssist(
  r: HandoffAssistResult,
  opts?: { phoneE164?: string },
): Promise<{ opened: boolean; needPick?: HandoffCandidate[]; query?: string }> {
  if (!opts?.phoneE164) {
    const prep = await prepareHandoffStage(r);
    if (!prep) return { opened: false };
    if (!prep.ready) {
      return { opened: false, needPick: prep.needPick, query: prep.query };
    }
    return { opened: await openHandoffUrl(prep.url) };
  }
  const url = (await enrichHandoffUrl(r, opts))?.trim();
  if (!url) return { opened: false };
  return { opened: await openHandoffUrl(url) };
}