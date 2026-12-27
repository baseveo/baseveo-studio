/**
 * Links to a file, for someone without a key.
 * @module
 */
import { encodeObjectName } from '../api/client';

/** The longest a signed URL can last, in seconds: 7 days. */
export const longestExpiry = 7 * 24 * 3600;

/** The lifetimes on offer, in seconds. */
export const expiries = [
  { label: '1 hour', seconds: 3600 },
  { label: '24 hours', seconds: 24 * 3600 },
  { label: '7 days', seconds: longestExpiry },
] as const;

/** Reads a lifetime typed in seconds, or says why the storage service would refuse it. */
export function parseExpiry(
  text: string,
): { readonly seconds: number } | { readonly error: string } {
  const seconds = /^\d+$/.test(text.trim()) ? Number(text) : 0;
  if (seconds < 1 || seconds > longestExpiry) {
    return { error: `Give a whole number of seconds, up to ${String(longestExpiry)} (7 days).` };
  }
  return { seconds };
}

/** The address of a file of a public bucket. */
export function publicURL(apiURL: string, bucket: string, name: string): string {
  return `${apiURL}/storage/v1/public/${encodeURIComponent(bucket)}/${encodeObjectName(name)}`;
}

/** A signed address that the storage service gave, made complete. */
export function completeSignedURL(apiURL: string, signedURL: string): string {
  return `${apiURL}/storage/v1${signedURL}`;
}
