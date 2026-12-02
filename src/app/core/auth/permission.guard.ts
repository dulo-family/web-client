import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Access, CurrentUser, canAccess } from './current-user';

/**
 * Pages for users who may do `access` on `feature` (from `/me`); everyone else goes home. Put it
 * below `signedInGuard`, which makes sure there is a sign-in to ask about, and give its route
 * `runGuardsAndResolvers: 'always'`: the shell navigates again when the user's permissions change,
 * and the guard then leads out of a page they lost.
 */
export function permissionGuard(feature: string, access: Access): CanActivateFn {
  return async () => {
    const user = inject(CurrentUser);
    const router = inject(Router);
    return canAccess(await user.load(), feature, access) ? true : router.createUrlTree(['/']);
  };
}
