import {
  appendContextEvents,
  ensureContextSession,
  purgeContextOlderThan,
  PURGE_CONTEXT_HOURS,
  type CaptureEvent,
} from "./osContextFuse.js";

/** Keep non-surfaced arbiter text in the episodic fuse path (≤24h). */
export async function bufferArbiterCapture(
  userId: string,
  input: {
    app: string;
    text: string;
    windowTitle?: string | null;
    category?: string | null;
  },
): Promise<{ buffered: boolean; sessionId: string }> {
  const sessionId = await ensureContextSession(userId);
  const tagged =
    input.category?.trim()
      ? `[${input.category.trim()}]\n${input.text.trim().slice(0, 550)}`
      : input.text.trim().slice(0, 600);
  const events: CaptureEvent[] = [
    {
      kind: "window_read",
      app: input.app,
      title: input.windowTitle ?? "arbiter_capture",
      text: tagged,
    },
  ];
  await appendContextEvents(userId, sessionId, events);
  await purgeContextOlderThan(userId, PURGE_CONTEXT_HOURS);
  return { buffered: true, sessionId };
}