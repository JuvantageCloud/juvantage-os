/**
 * Portal assist host actions (Phase D): copy staged text, open the link.
 * The Brain only returns a plan; the host does the opening. Nothing here submits a form.
 */
export type PortalAssistResult = {
  mode?: string;
  url?: string;
  clipboardText?: string;
  staged?: string[];
};

export function isPortalAssistResult(r: unknown): r is PortalAssistResult & { mode: "portal_assist" } {
  return Boolean(r && typeof r === "object" && (r as { mode?: string }).mode === "portal_assist");
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (window.juvantageOs?.copyText) {
      const res = await window.juvantageOs.copyText(text);
      return res.ok;
    }
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function stagePortalAssist(
  r: PortalAssistResult,
): Promise<{ copied: boolean; opened: boolean }> {
  const copied = r.clipboardText ? await copyText(r.clipboardText) : false;
  let opened = false;
  if (r.url && /^https?:\/\//i.test(r.url)) {
    if (window.juvantageOs?.openExternal) {
      opened = (await window.juvantageOs.openExternal(r.url)).ok;
    } else {
      window.open(r.url, "_blank", "noopener,noreferrer");
      opened = true;
    }
  }
  return { copied, opened };
}
