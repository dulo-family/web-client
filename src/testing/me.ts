import { Me } from '../app/core/api/api';

/** An active user who may view and edit people and view the administration. */
export const ME: Me = {
  id: 'u1',
  displayName: 'Ada Lovelace',
  email: 'ada@example.com',
  status: 'active',
  root: false,
  roles: ['editor'],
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
  roles: [],
  permissions: [],
};

/** A user an administrator disabled. */
export const DISABLED_ME: Me = { ...WAITING, status: 'disabled' };
