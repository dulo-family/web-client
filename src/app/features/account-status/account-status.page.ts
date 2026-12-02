import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ProblemMessages } from '../../core/api/problem-messages';
import { AuthService, safeReturnTo } from '../../core/auth/auth.service';
import { CurrentUser } from '../../core/auth/current-user';
import { LocaleService } from '../../core/i18n/locale.service';
import { action } from '../../ui/action/action';
import { AppBar } from '../../ui/app-bar/app-bar';
import { Button } from '../../ui/button/button';
import { MenuAccount, UserMenu } from '../../ui/user-menu/user-menu';
import { Wordmark } from '../../ui/wordmark/wordmark';

/**
 * For accounts that wait for an administrator's approval or are disabled: who is signed in and
 * why they can't go on. **Check again** asks `/me` once more and, once the account is active, goes
 * on to `returnTo` (or home). They can sign out from here.
 */
@Component({
  selector: 'dulo-account-status-page',
  imports: [AppBar, Button, TranslocoPipe, UserMenu, Wordmark],
  templateUrl: './account-status.page.html',
  styleUrl: './account-status.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountStatusPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly problems = inject(ProblemMessages);
  private readonly locale = inject(LocaleService);
  private readonly returnTo = safeReturnTo(
    inject(ActivatedRoute).snapshot.queryParamMap.get('returnTo'),
  );

  protected readonly user = inject(CurrentUser);
  /** `pending` or `disabled`; null while unknown (`/me` failed). */
  protected readonly status = computed(() => {
    const status = this.user.me()?.status;
    return status && status !== 'active' ? status : null;
  });
  /** The email under the name, when the name isn't the email already. */
  protected readonly email = computed(() => {
    const email = this.user.me()?.email;
    return email && email !== this.user.name() ? email : null;
  });
  protected readonly account = computed<MenuAccount>(() => ({
    name: this.user.name(),
    email: this.user.me()?.email ?? null,
  }));
  protected readonly error = computed(() => {
    this.locale.active();
    const error = this.user.error();
    return error ? this.problems.message(error) : null;
  });
  /** When the last check found the account unchanged; reset when the status changes. */
  protected readonly checkedAt = linkedSignal<string | null, Date | null>({
    source: this.status,
    computation: () => null,
  });

  protected readonly check = action(async () => {
    const before = this.status();
    const me = await this.user.reload();
    if (me?.status === 'active') {
      await this.router.navigateByUrl(this.returnTo, { replaceUrl: true });
    } else if (me && me.status === before) {
      this.checkedAt.set(new Date());
    }
  });
  protected readonly signOut = action(() => this.auth.signOut(), { leavesPage: true });
}
