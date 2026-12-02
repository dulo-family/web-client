import { AdminUser, IdentityProvider, Me } from '../../../core/api/api';

/**
 * The roles, as access levels from the fewest permissions to the most. Each allows everything the
 * one before it does. A user's level is the highest of their roles: the identity provider gives
 * some at every sign-in, which can only be raised here.
 */
export const ACCESS_LEVELS = ['viewer', 'contributor', 'editor', 'admin'] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

/** For users with none of the roles: they may sign in, but see nothing. */
export const NO_ACCESS = 'none';

/** The highest access level among role keys, as an index into `ACCESS_LEVELS`; -1 for none. */
export function levelOf(keys: readonly string[]): number {
  return Math.max(-1, ...keys.map((key) => ACCESS_LEVELS.indexOf(key as AccessLevel)));
}

/** The user's access level, from the identity provider or by hand: a role key, or `NO_ACCESS`. */
export function userLevel(user: AdminUser): AccessLevel | typeof NO_ACCESS {
  return ACCESS_LEVELS[levelOf([...user.claimRoles, ...user.manualRoles])] ?? NO_ACCESS;
}

/** Display name, else email, else id. */
export function userName(user: Pick<AdminUser, 'displayName' | 'email' | 'id'>): string {
  return user.displayName ?? user.email ?? user.id;
}

/** The display name of the identity provider a user signs in with, else its id. */
export function providerName(id: string, providers: readonly IdentityProvider[]): string {
  return providers.find((provider) => provider.id === id)?.displayName ?? id;
}

/** A moment, e.g. the last sign-in, as a date and time in the active language. */
export function dateTime(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );
}

/** Why nobody may change the user's status here, if so: it's you, or root. */
export type StatusLock = 'self' | 'root';

export function statusLock(me: Me | null, user: AdminUser): StatusLock | null {
  if (user.id === me?.id) {
    return 'self';
  }
  return user.root ? 'root' : null;
}
