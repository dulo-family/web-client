import { Location } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom, map } from 'rxjs';
import {
  API_BASE_URL,
  AdminUser,
  IdentityProvider,
  UserChange,
  apiUrl,
} from '../../../core/api/api';
import { ifMatch } from '../../../core/api/if-match';
import { CurrentUser } from '../../../core/auth/current-user';
import { dateTime } from '../../../core/i18n/date-time';
import { LocaleService } from '../../../core/i18n/locale.service';
import { UnsavedChanges } from '../../../core/unsaved/unsaved-changes';
import {
  ACCESS_LEVELS,
  AccessLevel,
  NO_ACCESS,
  levelOf,
  providerName,
  userName,
} from '../../../core/users/users';
import { action } from '../../../ui/action/action';
import { Button } from '../../../ui/button/button';
import { FormActions } from '../../../ui/form-actions/form-actions';
import { ConfirmDialog } from '../../../ui/dialog/confirm-dialog';
import { Loading } from '../../../ui/loading/loading';
import { Page } from '../../../ui/page/page';
import { ProblemAlert } from '../../../ui/problem-alert/problem-alert';
import { LevelLadder, LevelOption } from './level-ladder';
import { UserTotals } from './user-totals';
import { usersListParams } from './users-query';
import { statusLock } from './users';

type Status = AdminUser['status'];

const ADMIN_LEVEL = ACCESS_LEVELS.indexOf('admin');

function sameKeys(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((key) => b.includes(key));
}

/**
 * Administration → Users → a user: who they are, their status with approve, disable (after a
 * confirmation) or reactivate, and their access level, saved with `PATCH /admin/users/{id}`
 * against the version they were read at. The levels are the roles from the fewest permissions to
 * the most, shown as a ladder; the identity provider's is the lowest that can be picked here, and
 * a higher one is assigned by hand. Nobody changes their own status or root's; the page says why instead of
 * offering it. A user who waits for approval or is disabled can be deleted (after a confirmation),
 * with `administration: delete`; the page then goes back to the list. Read-only without
 * `administration: edit`.
 */
@Component({
  selector: 'dulo-user-page',
  imports: [
    Button,
    FormActions,
    LevelLadder,
    Loading,
    Page,
    ProblemAlert,
    RouterLink,
    TranslocoPipe,
  ],
  templateUrl: './user.page.html',
  styleUrl: './user.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserPage {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly locale = inject(LocaleService);
  private readonly transloco = inject(TranslocoService);
  private readonly dialog = inject(ConfirmDialog);
  private readonly totals = inject(UserTotals);
  private readonly currentUser = inject(CurrentUser);
  private readonly router = inject(Router);

  private readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id') ?? '')),
    { requireSync: true },
  );
  private readonly url = computed(() =>
    apiUrl(this.base, `/admin/users/${encodeURIComponent(this.id())}`),
  );

  /** The list's query when the page was opened from it, so the link back returns to the same list. */
  protected readonly listParams = usersListParams(inject(Location).getState());

  protected readonly user = httpResource<AdminUser>(() => this.url());
  private readonly providersResource = httpResource<IdentityProvider[]>(() =>
    apiUrl(this.base, '/identity-providers'),
  );

  /** The user as last read or saved; null until it has loaded. */
  protected readonly current = computed(() => (this.user.hasValue() ? this.user.value() : null));
  private readonly providers = computed(() =>
    this.providersResource.hasValue() ? this.providersResource.value() : [],
  );
  /** Until the user has arrived, and the providers, which name the user's provider. */
  protected readonly loading = computed(
    () =>
      this.current() === null ||
      (this.providersResource.isLoading() && !this.providersResource.hasValue()),
  );
  /** Why the page can't be shown, while there's nothing to show. */
  protected readonly loadError = computed(() =>
    this.current() === null ? (this.user.error() ?? null) : null,
  );

  protected readonly name = computed(() => {
    this.locale.active();
    const user = this.current();
    return user ? userName(user) : this.transloco.translate('placeholder.userName');
  });
  protected readonly provider = computed(() => {
    this.locale.active();
    const user = this.current();
    return user
      ? providerName(user.provider, this.providers())
      : this.transloco.translate('placeholder.provider');
  });
  /** Null for users from before the change history, whose first sign-in isn't known. */
  protected readonly firstSignIn = computed(() => {
    const user = this.current();
    if (!user) {
      return this.transloco.translate('placeholder.dateTime');
    }
    return user.firstSignIn ? dateTime(user.firstSignIn, this.locale.active()) : null;
  });
  protected readonly lastSignIn = computed(() => {
    const user = this.current();
    return user
      ? dateTime(user.lastSignIn, this.locale.active())
      : this.transloco.translate('placeholder.dateTime');
  });

  protected readonly editable = computed(() => this.currentUser.can('administration', 'edit'));
  /** Why the status can't be changed here, if it can't; null when the actions are offered. */
  protected readonly statusLock = computed(() => {
    const user = this.current();
    return user ? statusLock(this.currentUser.me(), user) : null;
  });
  /** Whether the user can be deleted: only one who waits for approval or is disabled. */
  protected readonly deletable = computed(() => {
    const status = this.current()?.status;
    return (
      (status === 'pending' || status === 'disabled') &&
      this.currentUser.can('administration', 'delete')
    );
  });
  /** Whether the level can be changed: root may do everything, whatever their level. */
  protected readonly levelEditable = computed(
    () => this.editable() && this.current()?.root === false,
  );

  /** The roles assigned by hand as last read or saved; equal by content, so a status change keeps the form. */
  private readonly savedManualRoles = computed(() => this.current()?.manualRoles ?? [], {
    equal: sameKeys,
  });
  /** The form's roles assigned by hand: they start over whenever the saved ones change. */
  private readonly manualRoles = linkedSignal<readonly string[]>(() => this.savedManualRoles());

  /** The level the identity provider gives at every sign-in, the lowest here; -1 for none. */
  private readonly floor = computed(() => levelOf(this.current()?.claimRoles ?? []));
  /** The identity provider's level when there are levels below it that can't be picked. */
  protected readonly floorLevel = computed(() =>
    this.floor() > 0 ? ACCESS_LEVELS[this.floor()] : null,
  );
  /** The chosen level: the highest the user has, from the identity provider or by hand. */
  protected readonly level = computed(() => {
    if (!this.current()) {
      return null;
    }
    return ACCESS_LEVELS[Math.max(this.floor(), levelOf(this.manualRoles()))] ?? NO_ACCESS;
  });

  protected readonly levelOptions = computed<readonly LevelOption[]>(() => {
    this.locale.active();
    const editable = this.levelEditable();
    const floor = this.floor();
    const option = (value: string, index: number): LevelOption => ({
      value,
      label: this.transloco.translate(`role.${value}`),
      description: this.transloco.translate(`admin.user.level.description.${value}`),
      disabled: !editable || index < floor,
      fromProvider: floor !== -1 && index === floor,
    });
    const levels = ACCESS_LEVELS.map((key, index) => option(key, index));
    // Without a level from the identity provider, the user may also have none at all.
    return floor === -1 && this.current() ? [option(NO_ACCESS, -1), ...levels] : levels;
  });

  protected readonly changed = computed(
    () => this.current() !== null && !sameKeys(this.manualRoles(), this.savedManualRoles()),
  );
  /** The version the last save made, to say it was saved until something changes. */
  private readonly savedVersion = signal<number | null>(null);
  protected readonly saved = computed(
    () =>
      !this.changed() &&
      this.savedVersion() !== null &&
      this.savedVersion() === this.current()?.version,
  );
  protected readonly statusError = signal<unknown>(null);
  protected readonly levelError = signal<unknown>(null);

  constructor() {
    inject(UnsavedChanges).track(this.changed);
  }

  /**
   * Picks an access level: its role is assigned by hand, unless the identity provider already
   * gives that level, and any other level assigned by hand goes.
   */
  protected setLevel(level: string | null): void {
    const index = ACCESS_LEVELS.indexOf(level as AccessLevel);
    this.manualRoles.update((roles) => [
      ...roles.filter((role) => !ACCESS_LEVELS.includes(role as AccessLevel)),
      ...(index > this.floor() ? [ACCESS_LEVELS[index]] : []),
    ]);
  }

  protected readonly changeStatus = action(async (status: Status) => {
    const user = this.current();
    if (!user || (status === 'disabled' && !(await this.confirmDisable(user)))) {
      return;
    }
    this.statusError.set(null);
    try {
      this.applied(await this.patch(user, { status }));
      void this.totals.refresh();
    } catch (error: unknown) {
      this.statusError.set(error);
    }
  });

  protected readonly remove = action(async () => {
    const user = this.current();
    if (!user || !(await this.confirmDelete(user))) {
      return;
    }
    this.statusError.set(null);
    try {
      await firstValueFrom(this.http.delete(this.url(), { headers: ifMatch(user.version) }));
    } catch (error: unknown) {
      this.statusError.set(error);
      return;
    }
    // A level not saved yet went with the user, so leaving mustn't ask about it.
    this.manualRoles.set(this.savedManualRoles());
    void this.totals.refresh();
    await this.router.navigate(['/admin/users'], { queryParams: this.listParams });
  });

  protected readonly saveLevel = action(async () => {
    const user = this.current();
    if (!user || !this.changed()) {
      return;
    }
    const manualRoles = this.manualRoles();
    if (this.locksOutSelf(user, manualRoles) && !(await this.confirmLockOut())) {
      return;
    }
    this.levelError.set(null);
    try {
      const saved = await this.patch(user, { manualRoles: [...manualRoles] });
      this.savedVersion.set(saved.version);
      this.applied(saved);
      if (saved.id === this.currentUser.me()?.id) {
        // Your own level decides what the app shows you, and which pages you may open.
        void this.currentUser.reload();
      }
    } catch (error: unknown) {
      this.levelError.set(error);
    }
  });

  protected submit(event: Event): void {
    event.preventDefault();
    void this.saveLevel();
  }

  /** Reads the user again, e.g. after someone else changed them. */
  protected reload(): void {
    this.statusError.set(null);
    this.levelError.set(null);
    this.user.reload();
  }

  private patch(user: AdminUser, change: UserChange): Promise<AdminUser> {
    return firstValueFrom(
      this.http.patch<AdminUser>(this.url(), change, { headers: ifMatch(user.version) }),
    );
  }

  private applied(saved: AdminUser): void {
    this.user.set(saved);
  }

  /** Whether you are taking yourself below Administrator, out of the administration (root never is). */
  private locksOutSelf(user: AdminUser, manualRoles: readonly string[]): boolean {
    const me = this.currentUser.me();
    return (
      me !== null &&
      !me.root &&
      user.id === me.id &&
      levelOf([...user.claimRoles, ...manualRoles]) < ADMIN_LEVEL
    );
  }

  private confirmLockOut(): Promise<boolean> {
    const t = (key: string) => this.transloco.translate(`admin.user.lockOutConfirm.${key}`);
    return this.dialog.confirm({
      title: t('title'),
      message: t('message'),
      confirm: t('confirm'),
      cancel: t('cancel'),
    });
  }

  private confirmDisable(user: AdminUser): Promise<boolean> {
    return this.confirmFor(user, 'disableConfirm');
  }

  private confirmDelete(user: AdminUser): Promise<boolean> {
    return this.confirmFor(user, 'deleteConfirm');
  }

  private confirmFor(
    user: AdminUser,
    question: 'disableConfirm' | 'deleteConfirm',
  ): Promise<boolean> {
    const t = (key: string) =>
      this.transloco.translate(`admin.user.${question}.${key}`, { name: userName(user) });
    return this.dialog.confirm({
      title: t('title'),
      message: t('message'),
      confirm: t('confirm'),
      cancel: t('cancel'),
    });
  }
}
