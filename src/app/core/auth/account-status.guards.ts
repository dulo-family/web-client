import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { AuthService, safeReturnTo } from './auth.service';
import { CurrentUser } from './current-user';

/** The page for accounts that wait for approval or are disabled. */
export const ACCOUNT_STATUS_PATH = '/account-status';

/** The account status page, which returns to `url` once the account is active. */
export function accountStatusUrl(router: Router, url: string): UrlTree {
  return router.createUrlTree([ACCOUNT_STATUS_PATH], {
    queryParams: url === '/' || url.startsWith(ACCOUNT_STATUS_PATH) ? {} : { returnTo: url },
  });
}

/**
 * The app's own pages: an account that waits for approval or is disabled goes to the account
 * status page, which says why, instead. Put it after `signedInGuard`. While the user is unknown
 * (signed out, or `/me` failed) it lets the page open, which then shows the server's answer.
 */
export const activeAccountGuard: CanActivateFn = async (_route, state) => {
  const router = inject(Router);
  const user = inject(CurrentUser);
  // Guards of one route run side by side: wait for the session `signedInGuard` may be restoring.
  if ((await inject(AuthService).accessToken()) === null) {
    return true;
  }
  const me = await user.load();
  return me && me.status !== 'active' ? accountStatusUrl(router, state.url) : true;
};

/**
 * The account status page: active users go on to `returnTo`, or home. Put it after
 * `signedInGuard`; like `activeAccountGuard`, it waits for the session that one may be restoring.
 */
export const inactiveAccountGuard: CanActivateFn = async (route) => {
  const router = inject(Router);
  const user = inject(CurrentUser);
  await inject(AuthService).accessToken();
  const me = await user.load();
  return me?.status === 'active'
    ? router.parseUrl(safeReturnTo(route.queryParamMap.get('returnTo')))
    : true;
};
