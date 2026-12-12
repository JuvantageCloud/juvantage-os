import aliases from "./config/entity_aliases.json" with { type: "json" };

export type EntityAliasEntry = {
  messagesTo: string;
  contactName: string | null;
};

export type ResolvedRecipient = {
  /** Label for Messages/Mail To field */
  messagesTo: string;
  /** Human name from address book / alias table when known */
  contactLabel: string | null;
  /** Normalized lookup key when an alias row matched */
  entityKey: string | null;
};

type AliasFile = {
  entries?: Record<string, EntityAliasEntry>;
};

function aliasTable(): Record<string, EntityAliasEntry> {
  return (aliases as AliasFile).entries ?? {};
}

function normalizeKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Rules + LLM often emit "Sister" or "my sister" — normalize to a stable To label.
 * v1: static alias file; v2: Mac Contacts + recent threads.
 */
export function resolveRecipientEntity(raw: string | null | undefined): ResolvedRecipient | null {
  if (!raw?.trim()) return null;
  const trimmed = raw.trim();
  const key = normalizeKey(trimmed);
  const table = aliasTable();
  const hit = table[key];
  if (hit) {
    return {
      messagesTo: hit.messagesTo,
      contactLabel: hit.contactName,
      entityKey: key,
    };
  }
  const titled =
    trimmed.length <= 32 && /^[a-z]/i.test(trimmed)
      ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
      : trimmed;
  return {
    messagesTo: titled.slice(0, 80),
    contactLabel: null,
    entityKey: null,
  };
}

/** Merge resolution fields into arbiter evidence at ingest time. */
export function applyRecipientResolution<T extends { recipient?: string | null }>(arbiter: T): T {
  const recipient = arbiter.recipient;
  if (typeof recipient !== "string" || !recipient.trim()) return arbiter;
  const resolved = resolveRecipientEntity(recipient);
  if (!resolved) return arbiter;
  return {
    ...arbiter,
    recipient: resolved.messagesTo,
    ...(resolved.contactLabel ? { contactLabel: resolved.contactLabel } : {}),
    ...(resolved.entityKey ? { entityKey: resolved.entityKey } : {}),
  } as T;
}