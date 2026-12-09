import { Provider, signal } from '@angular/core';
import { AdminUser, IdentityProvider, Me, Schemas } from '../app/core/api/api';
import { Access, CurrentUser, canAccess } from '../app/core/auth/current-user';

const ALL: Me['permissions'][number]['access'] = ['view', 'create', 'edit', 'delete'];

export const PROVIDERS: IdentityProvider[] = [
  {
    id: 'pocket',
    displayName: 'PocketID',
    type: 'oidc',
    signInPath: '/oauth2/authorization/pocket',
  },
];

function user(fields: Partial<AdminUser> & Pick<AdminUser, 'id'>): AdminUser {
  return {
    displayName: null,
    email: null,
    provider: 'pocket',
    status: 'active',
    root: false,
    claimRoles: [],
    manualRoles: [],
    firstSignIn: '2026-10-12T16:45:00Z',
    lastSignIn: '2026-11-30T09:30:00Z',
    version: 1,
    ...fields,
  };
}

/** Root, who did the setup. */
export const ROOT = user({
  id: 'root',
  displayName: 'Rosa Root',
  email: 'rosa@example.com',
  root: true,
  claimRoles: ['admin'],
});
/** An administrator who isn't root: the provider gives Viewer, Administrator is by hand. */
export const ADMIN = user({
  id: 'gate',
  displayName: 'Gus Gate',
  email: 'gus@example.com',
  claimRoles: ['viewer'],
  manualRoles: ['admin'],
});
export const EDITOR = user({
  id: 'ed',
  displayName: 'Edna',
  claimRoles: ['viewer'],
  manualRoles: ['editor'],
});
export const PENDING = user({
  id: 'new',
  email: 'new@example.com',
  status: 'pending',
  claimRoles: ['viewer'],
  version: 4,
});
export const PENDING_ADMIN = user({
  id: 'boss',
  displayName: 'Bea Boss',
  status: 'pending',
  claimRoles: ['admin'],
});
export const DISABLED = user({ id: 'gone', displayName: 'Gil Gone', status: 'disabled' });

/** As the server lists them: oldest first. */
export const USERS: AdminUser[] = [ROOT, ADMIN, EDITOR, DISABLED, PENDING, PENDING_ADMIN];

/** `/me` of an administrator. */
export function meOf(user: AdminUser, permissions: Me['permissions']): Me {
  return {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
    status: user.status,
    root: user.root,
    provider: user.provider,
    claimRoles: user.claimRoles,
    manualRoles: user.manualRoles,
    firstSignIn: user.firstSignIn,
    lastSignIn: user.lastSignIn,
    roles: [...user.claimRoles, ...user.manualRoles],
    permissions,
  };
}

export const ROOT_ME = meOf(ROOT, [
  { feature: 'people', access: ALL },
  { feature: 'administration', access: ALL },
]);
export const ADMIN_ME = meOf(ADMIN, [
  { feature: 'people', access: ALL },
  { feature: 'administration', access: ALL },
]);
/** May view the administration, but not change it. */
export const OBSERVER_ME: Me = {
  ...meOf(EDITOR, [
    { feature: 'people', access: ['view'] },
    { feature: 'administration', access: ['view'] },
  ]),
  id: 'observer',
};

/** A CurrentUser that knows `me` from the start. */
export function provideCurrentUser(me: Me): Provider {
  const reload = () => Promise.resolve(me);
  return {
    provide: CurrentUser,
    useValue: {
      me: signal(me),
      can: (feature: string, access: Access) => canAccess(me, feature, access),
      reload,
      load: reload,
    },
  };
}

/** How many of the users there are per status. */
export function countsOf(users: readonly AdminUser[]): Schemas['UserCounts'] {
  const count = (status: AdminUser['status']) =>
    users.filter((user) => user.status === status).length;
  return { pending: count('pending'), active: count('active'), disabled: count('disabled') };
}

/**
 * A page as `GET /admin/users` answers it: `items` with `counts` of every user given (or
 * `options.counts`), the cursor of the next page, if any, and how many match on all pages (the
 * items given, or `options.total`).
 */
export function usersPage(
  items: readonly AdminUser[],
  options: {
    readonly next?: string;
    readonly counts?: Schemas['UserCounts'];
    readonly total?: number;
  } = {},
): Schemas['UserPageResponse'] {
  return {
    items: [...items],
    next: options.next ?? null,
    counts: options.counts ?? countsOf(items),
    total: options.total ?? items.length,
  };
}
