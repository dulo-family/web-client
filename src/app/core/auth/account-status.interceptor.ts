import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { isProblem } from '../api/problem';
import { ACCOUNT_STATUS_PATH, accountStatusUrl } from './account-status.guards';
import { CurrentUser } from './current-user';

/**
 * An account an administrator disabled (or set back to waiting) while it was in use gets 403
 * `account-disabled` or `account-pending`: ask `/me` again, so the app knows, and go to the account
 * status page, which says why. The call still fails.
 */
export const accountStatusInterceptor: HttpInterceptorFn = (request, next) => {
  const router = inject(Router);
  const user = inject(CurrentUser);
  return next(request).pipe(
    catchError((error: unknown) => {
      if (
        (isProblem(error, 'account-pending') || isProblem(error, 'account-disabled')) &&
        !user.loading()
      ) {
        void user.reload().then((me) => {
          if (me && me.status !== 'active' && !router.url.startsWith(ACCOUNT_STATUS_PATH)) {
            void router.navigateByUrl(accountStatusUrl(router, router.url));
          }
        });
      }
      return throwError(() => error);
    }),
  );
};
