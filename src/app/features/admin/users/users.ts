import { AdminUser, Me } from '../../../core/api/api';

/** Why nobody may change the user's status here, if so: it's you, or root. */
export type StatusLock = 'self' | 'root';

export function statusLock(me: Me | null, user: AdminUser): StatusLock | null {
  if (user.id === me?.id) {
    return 'self';
  }
  return user.root ? 'root' : null;
}
