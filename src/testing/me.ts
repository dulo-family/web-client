import { Me } from '../app/core/api/api';

/** An active user who may view and edit people and view the administration. */
export const ME: Me = {
  id: 'u1',
  displayName: 'Ada Lovelace',
  email: 'ada@example.com',
  status: 'active',
  root: false,
  provider: 'pocket',
  claimRoles: ['viewer'],
  manualRoles: ['editor'],
  firstSignIn: '2026-10-12T16:45:00Z',
  lastSignIn: '2026-11-30T09:30:00Z',
  roles: ['viewer', 'editor'],
  permissions: [
    { feature: 'people', access: ['view', 'edit'] },
    { feature: 'administration', access: ['view'] },
  ],
};

/** An active user without the administration. */
export const VIEWER: Me = {
  ...ME,
  id: 'u2',
  displayName: 'Ben',
  email: null,
  claimRoles: ['viewer'],
  manualRoles: [],
  roles: ['viewer'],
  permissions: [{ feature: 'people', access: ['view'] }],
};

/** A user waiting for an administrator's approval: no permissions until then. */
export const WAITING: Me = {
  ...ME,
  id: 'u3',
  displayName: 'Cleo',
  email: 'cleo@example.com',
  status: 'pending',
  claimRoles: [],
  manualRoles: [],
  roles: [],
  permissions: [],
};

/** A user an administrator disabled. */
export const DISABLED_ME: Me = { ...WAITING, status: 'disabled' };
