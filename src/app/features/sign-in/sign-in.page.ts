import { httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  InjectionToken,
  computed,
  effect,
  inject,
  linkedSignal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { API_BASE_URL, IdentityProvider, apiUrl } from '../../core/api/api';
import { isServerUnreachable } from '../../core/api/problem';
import { ProblemMessages } from '../../core/api/problem-messages';
import { AuthService, safeReturnTo } from '../../core/auth/auth.service';
import { LocaleService } from '../../core/i18n/locale.service';
import { action } from '../../ui/action/action';
import { Button } from '../../ui/button/button';
import { AppBar } from '../../ui/app-bar/app-bar';
import { UserMenu } from '../../ui/user-menu/user-menu';
import { Wordmark } from '../../ui/wordmark/wordmark';

/** How long the sign-in page waits before asking a server it couldn't reach again, in ms. */
export const SERVER_RETRY_DELAY = new InjectionToken<number>('SERVER_RETRY_DELAY', {
  providedIn: 'root',
  factory: () => 3000,
});

/**
 * One button per identity provider; each starts the sign-in with that provider. While the server
 * can't be reached (e.g. while it starts) the page asks again by itself. If it opened only because
 * a stored session couldn't be checked, and the session turns out to be valid once the server
 * answers, it goes back to where the user was.
 */
@Component({
  selector: 'dulo-sign-in-page',
  imports: [AppBar, Button, TranslocoPipe, UserMenu, Wordmark],
  templateUrl: './sign-in.page.html',
  styleUrl: './sign-in.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignInPage {
  private readonly auth = inject(AuthService);
  private readonly problems = inject(ProblemMessages);
  private readonly locale = inject(LocaleService);
  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly base = inject(API_BASE_URL);

  private readonly returnTo =
    this.query.get('returnTo') ?? this.auth.takeReturnAfterSignOut() ?? '/';
  /**
   * A refresh token is stored but there's no session: refreshing failed without the server's
   * answer (a rejected token is removed). Loading the providers refreshes again on the way.
   */
  private readonly restoring = !this.auth.signedIn() && this.auth.hasRefreshToken();

  protected readonly failed = this.query.get('error') === 'sign-in-failed';
  protected readonly providers = httpResource<IdentityProvider[]>(() =>
    apiUrl(this.base, '/identity-providers'),
  );
  /** The last failure to load them, kept while asking again so the message stays put. */
  private readonly failure = linkedSignal<{ error: unknown; loading: boolean }, unknown>({
    source: () => ({ error: this.providers.error(), loading: this.providers.isLoading() }),
    computation: (now, previous) => (now.loading ? (previous?.value ?? null) : (now.error ?? null)),
  });
  protected readonly loadError = computed(() => {
    this.locale.active();
    const error = this.failure();
    return error ? this.problems.message(error) : null;
  });
  /** The server couldn't be reached, so the page asks again by itself. */
  protected readonly retrying = computed(() => {
    const error = this.failure();
    return error !== null && isServerUnreachable(error);
  });
  protected readonly signIn = action(
    (provider: IdentityProvider) => this.auth.signIn(provider.id, this.returnTo),
    { leavesPage: true },
  );

  constructor() {
    const delay = inject(SERVER_RETRY_DELAY);
    effect((onCleanup) => {
      const error = this.providers.error();
      if (error && isServerUnreachable(error)) {
        const timer = setTimeout(() => this.providers.reload(), delay);
        onCleanup(() => clearTimeout(timer));
      }
    });

    const router = inject(Router);
    effect(() => {
      if (this.restoring && this.auth.signedIn()) {
        void router.navigateByUrl(safeReturnTo(this.returnTo), { replaceUrl: true });
      }
    });
  }
}
