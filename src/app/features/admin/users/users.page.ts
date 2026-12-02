import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import {
  API_BASE_URL,
  AdminUser,
  IdentityProvider,
  UserChange,
  apiUrl,
} from '../../../core/api/api';
import { ifMatch } from '../../../core/api/if-match';
import { CurrentUser } from '../../../core/auth/current-user';
import { LocaleService } from '../../../core/i18n/locale.service';
import { action } from '../../../ui/action/action';
import { Button } from '../../../ui/button/button';
import { Loading } from '../../../ui/loading/loading';
import { Page } from '../../../ui/page/page';
import { ProblemAlert } from '../../../ui/problem-alert/problem-alert';
import { UserList } from './user-list';
import { dateTime, providerName, userLevel, userName } from './users';

type Status = AdminUser['status'];

/** A user as the list shows them; `placeholder` rows give the list its shape while it loads. */
interface UserRow {
  readonly id: string;
  readonly name: string;
  /** The email, when the name is something else. */
  readonly email: string | null;
  /** Translation key of the access level. */
  readonly level: string;
  readonly provider: string;
  readonly lastSignIn: string;
  readonly self: boolean;
  readonly root: boolean;
  readonly user: AdminUser | null;
}

interface UserGroup {
  readonly status: Status;
  readonly rows: readonly UserRow[];
}

/** Users waiting for approval first: they are the ones who need something. */
const STATUS_ORDER: readonly Status[] = ['pending', 'active', 'disabled'];

const PLACEHOLDER_GROUPS: readonly UserGroup[] = [
  {
    status: 'active',
    rows: [1, 2, 3].map((n) => ({
      id: `placeholder-${n}`,
      name: 'placeholder.userName',
      email: null,
      level: 'role.viewer',
      provider: 'placeholder.provider',
      lastSignIn: 'placeholder.dateTime',
      self: false,
      root: false,
      user: null,
    })),
  },
];

/**
 * Administration → Users: everyone who has signed in, those waiting for approval first, then the
 * active and the disabled ones, with their access level, identity provider and last sign-in. Waiting
 * users can be approved right here; everything else is on the user's page.
 */
@Component({
  selector: 'dulo-users-page',
  imports: [Button, Loading, Page, ProblemAlert, RouterLink, TranslocoPipe],
  templateUrl: './users.page.html',
  styleUrl: './users.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsersPage {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly locale = inject(LocaleService);
  private readonly currentUser = inject(CurrentUser);
  protected readonly list = inject(UserList);

  private readonly providersResource = httpResource<IdentityProvider[]>(() =>
    apiUrl(this.base, '/identity-providers'),
  );
  private readonly providers = computed(() =>
    this.providersResource.hasValue() ? this.providersResource.value() : [],
  );

  protected readonly editable = computed(() => this.currentUser.can('administration', 'edit'));
  /** Until the users and the providers have both arrived once. */
  protected readonly loading = computed(
    () =>
      this.list.users() === null ||
      (this.providersResource.isLoading() && !this.providersResource.hasValue()),
  );
  /** Why the users can't be shown, while there's nothing to show and nothing on its way. */
  protected readonly loadError = computed(() =>
    this.list.users() === null && !this.list.loading() ? this.list.error() : null,
  );
  protected readonly approveError = signal<unknown>(null);

  protected readonly groups = computed<readonly UserGroup[]>(() => {
    const users = this.list.users();
    if (!users || this.loading()) {
      return PLACEHOLDER_GROUPS;
    }
    const me = this.currentUser.me();
    const providers = this.providers();
    const language = this.locale.active();
    const row = (user: AdminUser): UserRow => ({
      id: user.id,
      name: userName(user),
      email: user.displayName && user.email ? user.email : null,
      level: `role.${userLevel(user)}`,
      provider: providerName(user.provider, providers),
      lastSignIn: dateTime(user.lastSignIn, language),
      self: user.id === me?.id,
      root: user.root,
      user,
    });
    return STATUS_ORDER.map((status) => ({
      status,
      rows: users.filter((user) => user.status === status).map(row),
    })).filter((group) => group.rows.length > 0);
  });

  constructor() {
    void this.list.load();
  }

  protected readonly approve = action(async (user: AdminUser) => {
    this.approveError.set(null);
    const change: UserChange = { status: 'active' };
    try {
      const saved = await firstValueFrom(
        this.http.patch<AdminUser>(
          apiUrl(this.base, `/admin/users/${encodeURIComponent(user.id)}`),
          change,
          { headers: ifMatch(user.version) },
        ),
      );
      this.list.replace(saved);
    } catch (error: unknown) {
      this.approveError.set(error);
    }
  });

  /** Reads the list again, e.g. after someone else changed a user. */
  protected reload(): void {
    this.approveError.set(null);
    void this.list.load();
  }
}
