/**
 * Editing a user's metadata as JSON text. The auth service merges what it receives, so an edit
 * is sent as the keys that changed, and those that went, as null.
 * @module
 */

/** A user's user_metadata or app_metadata. */
export type Metadata = Readonly<Record<string, unknown>>;

/** The JSON object that text holds, or why it is not one. */
export function parseMetadata(
  text: string,
): { readonly metadata: Metadata } | { readonly error: string } {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (caught) {
    return {
      error: `Not valid JSON: ${caught instanceof Error ? caught.message : 'cannot read it'}`,
    };
  }
  if (!isObject(value)) {
    return { error: 'Metadata is a JSON object, such as {"plan": "pro"}.' };
  }
  return { metadata: value };
}

function isObject(value: unknown): value is Metadata {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The keys to send so that before becomes after, or null when nothing changed. */
export function metadataChanges(before: Metadata, after: Metadata): Metadata | null {
  const changes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(after)) {
    if (!Object.hasOwn(before, key) || JSON.stringify(before[key]) !== JSON.stringify(value)) {
      changes[key] = value;
    }
  }
  for (const key of Object.keys(before)) {
    if (!Object.hasOwn(after, key)) {
      changes[key] = null;
    }
  }
  return Object.keys(changes).length === 0 ? null : changes;
}
