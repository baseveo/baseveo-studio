/**
 * What the screen says of an account.
 * @module
 */
import type { User } from '../api/schemas';

/** Whether the user is banned now: a ban that has ended stays on the account. */
export function isBanned(user: User, now = Date.now()): boolean {
  return user.banned_until !== null && Date.parse(user.banned_until) > now;
}

/** How a user without an address is named. */
export function userName(user: User): string {
  return user.email ?? `Anonymous user ${user.id}`;
}

/** What the user signs in with: their providers, once each, or email. */
export function signInMethods(user: User): string {
  if (user.identities.length > 0) {
    return [...new Set(user.identities.map((identity) => identity.provider))].join(', ');
  }
  return user.is_anonymous ? '—' : 'email';
}

/** A moment, for a reader, or dash when there is none. */
export function moment(value: string | null): string {
  return value === null ? '—' : new Date(value).toLocaleString('en-US');
}
