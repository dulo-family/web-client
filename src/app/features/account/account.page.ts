import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { API_BASE_URL, IdentityProvider, apiUrl } from '../../core/api/api';
import { CurrentUser } from '../../core/auth/current-user';
import { dateTime } from '../../core/i18n/date-time';
import { LocaleService } from '../../core/i18n/locale.service';
import {
  ACCESS_LEVELS,
  AccessLevel,
  NO_ACCESS,
  levelOf,
  providerName,
} from '../../core/users/users';
import { Button } from '../../ui/button/button';
import { Loading } from '../../ui/loading/loading';
import { Page } from '../../ui/page/page';
import { ProblemAlert } from '../../ui/problem-alert/problem-alert';

/** Where the user's level comes from: the identity provider's claims, an administrator, or nobody. */
export type LevelSource = 'provider' | 'administrator' | 'none';

/**
 * Your account: who you are to Dulo, how you sign in and what you may do, for every active user.
 * Read-only: the name and email come from the identity provider, the level from it or from an
 * administrator. It shows what `CurrentUser` knows at once, blurred, and asks `/me` again, so a
 * level an administrator just changed shows. Administrators get a link to the user's page in the
 * administration, where it can be changed.
 */
@Component({
  selector: 'dulo-account-page',
  imports: [Button, Loading, Page, ProblemAlert, RouterLink, TranslocoPipe],
  templateUrl: './account.page.html',
  styleUrl: './account.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountPage {
  private readonly base = inject(API_BASE_URL);
  private readonly locale = inject(LocaleService);
  private readonly transloco = inject(TranslocoService);
  protected readonly user = inject(CurrentUser);

  private readonly providersResource = httpResource<IdentityProvider[]>(() =>
    apiUrl(this.base, '/identity-providers'),
  );

  protected readonly me = this.user.me;
  /** While `/me` is asked again, and until the providers, which name the user's, have arrived. */
  protected readonly loading = computed(
    () =>
      this.me() === null ||
      this.user.loading() ||
      (this.providersResource.isLoading() && !this.providersResource.hasValue()),
  );
  /** Why the page can't be shown, while there's nothing to show. */
  protected readonly loadError = computed(() =>
    this.me() === null && !this.user.loading() ? this.user.error() : null,
  );

  protected readonly name = computed(() => {
    this.locale.active();
    return this.user.name() ?? this.transloco.translate('placeholder.userName');
  });
  protected readonly provider = computed(() => {
    this.locale.active();
    const me = this.me();
    return me && this.providersResource.hasValue()
      ? providerName(me.provider, this.providersResource.value())
      : this.transloco.translate('placeholder.provider');
  });
  /** Null for users from before the change history, whose first sign-in isn't known. */
  protected readonly firstSignIn = computed(() => {
    const me = this.me();
    if (!me) {
      return this.transloco.translate('placeholder.dateTime');
    }
    return me.firstSignIn ? dateTime(me.firstSignIn, this.locale.active()) : null;
  });
  protected readonly lastSignIn = computed(() => {
    const me = this.me();
    return me
      ? dateTime(me.lastSignIn, this.locale.active())
      : this.transloco.translate('placeholder.dateTime');
  });

  /** The highest of the user's roles, as an index into `ACCESS_LEVELS`; -1 for none. */
  private readonly levelIndex = computed(() => {
    const me = this.me();
    return me ? levelOf([...me.claimRoles, ...me.manualRoles]) : ACCESS_LEVELS.indexOf('viewer');
  });
  protected readonly level = computed<AccessLevel | typeof NO_ACCESS>(
    () => ACCESS_LEVELS[this.levelIndex()] ?? NO_ACCESS,
  );
  /** What the level allows, from the lowest level up to it: each adds to the one below. */
  protected readonly abilities = computed<readonly string[]>(() =>
    this.levelIndex() === -1 ? [NO_ACCESS] : ACCESS_LEVELS.slice(0, this.levelIndex() + 1),
  );
  /**
   * The identity provider's when it gives this level, even if an administrator assigned the same
   * too: it comes back at every sign-in. An administrator's when theirs is higher.
   */
  protected readonly source = computed<LevelSource>(() => {
    const me = this.me();
    if (!me || this.levelIndex() === -1) {
      return 'none';
    }
    return levelOf(me.claimRoles) === this.levelIndex() ? 'provider' : 'administrator';
  });

  protected readonly administrator = computed(() => this.user.can('administration', 'view'));

  constructor() {
    void this.user.reload();
  }

  protected reload(): void {
    void this.user.reload();
  }
}
