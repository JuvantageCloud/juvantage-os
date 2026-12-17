/// <reference types="vite/client" />

export type OsBridge = {
  toggleSheet: () => Promise<{ ok: boolean }>;
  openDesktop: (loopId?: string | null) => Promise<{ ok: boolean }>;
  undock: () => Promise<{ ok: boolean }>;
  closeSheet: () => Promise<{ ok: boolean }>;
  /** Tell the float that Approve just closed a context. */
  contextClosed?: () => Promise<{ ok: boolean }>;
  onContextClosed?: (cb: () => void) => () => void;
  stubAction: (action: string) => Promise<{ ok: boolean; action: string; stub: boolean }>;
  openExternal: (url: string) => Promise<{ ok: boolean; error?: string }>;
  /** Mac Contacts lookup for Messages handoff (recipient token → phone when allowed). */
  resolveHandoffRecipient?: (query: string) => Promise<{
    ok: boolean;
    resolved?: boolean;
    ambiguous?: boolean;
    displayName?: string;
    phoneE164?: string;
    source?: string;
    candidates?: Array<{
      displayName: string;
      phoneE164: string;
      score?: number;
      source?: string;
    }>;
  }>;
  /** Put plain text on the system clipboard (portal assist). */
  copyText?: (text: string) => Promise<{ ok: boolean; error?: string }>;
  ambientSample: () => Promise<{
    ok: boolean;
    idleSeconds: number;
    app: string;
    title: string | null;
    url: string | null;
  }>;
  arbiterStatus?: () => Promise<{
    axTrusted: boolean;
    armed: boolean;
    bundleId?: string;
    runPath?: string;
    notesAutomationOk?: boolean;
    debounceSeconds?: number;
    lastLine?: string;
    lastOk?: boolean;
    lastDetail?: string;
    lastAt?: string;
  }>;
  setArbiterConfig?: (opts: { debounceSeconds?: number }) => Promise<{
    debounceSeconds: number;
  }>;
  recheckAccessibility?: (opts?: { prompt?: boolean }) => Promise<{
    axTrusted: boolean;
    bundleId: string;
    runPath: string;
  }>;
  ensureHostSession?: () => Promise<{ ok: boolean; email?: string }>;
  captureForegroundNow?: () => Promise<{ ok: boolean; detail?: string }>;
  /** @deprecated use captureForegroundNow */
  captureNotesNow?: () => Promise<{ ok: boolean; detail?: string }>;
  episodicContext?: () => Promise<{
    ok: boolean;
    app: string;
    title: string | null;
    text: string | null;
    url?: string | null;
    axTrusted?: boolean;
  }>;
  clipContext: () => Promise<{
    ok: boolean;
    idleSeconds: number;
    app: string;
    title: string;
    summary: string;
  }>;
  onClipHotkey: (cb: () => void) => () => void;
  onVoiceTranscript?: (cb: (text: string) => void) => () => void;
  voiceResult?: (result: { ok: boolean; message: string }) => Promise<{ ok: boolean }>;
  platform: string;
  /** True inside macOS WKWebView (native title bar owns chrome). */
  hostShell?: boolean;
};

declare global {
  interface Window {
    juvantageOs?: OsBridge;
  }
}

export {};
