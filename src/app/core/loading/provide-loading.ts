import { EnvironmentProviders, inject, provideEnvironmentInitializer } from '@angular/core';
import {
  NavigationCancel,
  NavigationCancellationCode,
  NavigationEnd,
  NavigationError,
  NavigationSkipped,
  NavigationStart,
  Router,
} from '@angular/router';
import { LoadingIndicator } from './loading-indicator';
import { pagePath } from './page-path';

/**
 * Counts each page change from its start until it ends, is cancelled (also by a newer one or a
 * guard's redirect) or fails: the time to load the page's code and run its guards and resolvers.
 * Requests made while a page opens (guards, resolvers) fall inside that time; data a page loads
 * afterwards doesn't count: it shows its own state (`duloLoading`). A navigation that keeps the
 * page's path (only its query changes, e.g. a list's filters) isn't a page change, so it doesn't
 * count either: the page shows the new data loading.
 *
 * The bar stays out of sight until the first page has opened: before that the page is empty, and
 * on a new server the setup intro comes first (it hides the bar itself while it plays).
 */
export function provideLoadingIndicator(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const indicator = inject(LoadingIndicator);
    const pending = new Map<number, () => void>();
    let showAfterStart: (() => void) | undefined = indicator.hide();
    const router = inject(Router);
    router.events.subscribe((event) => {
      if (
        showAfterStart &&
        (event instanceof NavigationEnd ||
          event instanceof NavigationError ||
          (event instanceof NavigationCancel && event.code !== NavigationCancellationCode.Redirect))
      ) {
        // A guard's redirect cancels the first navigation and starts another: wait for that one.
        showAfterStart();
        showAfterStart = undefined;
      }
      if (event instanceof NavigationStart) {
        // Until the navigation has passed its guards, `router.url` is still the page it leaves.
        if (router.navigated && pagePath(event.url) === pagePath(router.url)) {
          return;
        }
        pending.set(event.id, indicator.begin());
      } else if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError ||
        event instanceof NavigationSkipped
      ) {
        pending.get(event.id)?.();
        pending.delete(event.id);
      }
    });
  });
}
