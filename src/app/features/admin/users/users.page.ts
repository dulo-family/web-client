import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import {
  API_BASE_URL,
  AdminUser,
  IdentityProvider,
  Schemas,
  UserChange,
  apiUrl,
} from '../../../core/api/api';
import { ifMatch } from '../../../core/api/if-match';
import { addressSearch, queryChanger } from '../../../core/api/list-address';
import { pagedList } from '../../../core/api/paged-list';
import { CurrentUser } from '../../../core/auth/current-user';
import { LocaleService } from '../../../core/i18n/locale.service';
import { action } from '../../../ui/action/action';
import { Button } from '../../../ui/button/button';
import { SearchField, SelectField, SelectOption } from '../../../ui/filters/filters';
import { Loading } from '../../../ui/loading/loading';
import { Page } from '../../../ui/page/page';
import { ProblemAlert } from '../../../ui/problem-alert/problem-alert';
import { UserTotals } from './user-totals';
import { dateTime } from '../../../core/i18n/date-time';
import { providerName, userLevel, userName } from '../../../core/users/users';
import {
  DEFAULT_ORDER,
  USER_LEVELS,
  USER_ORDERS,
  USER_SEARCH_MAX_LENGTH,
  USER_STATUSES,
  UserStatus,
  UsersQuery,
  fromUsersList,
  hasFilters,
  readUsersQuery,
  sameUsersQuery,
  usersQueryParams,
  usersRequestParams,
} from './users-query';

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

const PLACEHOLDER_ROWS: readonly UserRow[] = [1, 2, 3].map((n) => ({
  id: `placeholder-${n}`,
  name: 'placeholder.userName',
  email: null,
  level: 'role.viewer',
  provider: 'placeholder.provider',
  lastSignIn: 'placeholder.dateTime',
  self: false,
  root: false,
  user: null,
}));

/**
 * Administration → Users: everyone who has signed in, by status in tabs (those waiting for
 * approval first), with their access level, identity provider and last sign-in, a page at a
 * time. The address holds the tab, the search, the filters and the order, and each change of it
 * asks the server for the matching users. Waiting users can be approved right here; everything
 * else is on the user's page.
 */
@Component({
  selector: 'dulo-users-page',
  imports: [
    Button,
    Loading,
    Page,
    ProblemAlert,
    RouterLink,
    SearchField,
    SelectField,
    TranslocoPipe,
  ],
  templateUrl: './users.page.html',
  styleUrl: './users.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsersPage {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly route = inject(ActivatedRoute);
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);
  private readonly currentUser = inject(CurrentUser);
  private readonly totals = inject(UserTotals);

  protected readonly statuses = USER_STATUSES;
  protected readonly searchMaxLength = USER_SEARCH_MAX_LENGTH;

  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly query = computed(() => readUsersQuery(this.params()), {
    equal: sameUsersQuery,
  });
  /** The tab shown: the address's, else Waiting when someone waits for approval, else Active. */
  protected readonly status = computed<UserStatus | null>(() => {
    const status = this.query().status;
    if (status) {
      return status;
    }
    const counts = this.totals.counts();
    if (counts) {
      return counts.pending > 0 ? 'pending' : 'active';
    }
    return this.totals.error() && !this.totals.loading() ? 'active' : null;
  });

  protected readonly list = pagedList<Schemas['UserPageResponse']>(() => {
    const status = this.status();
    return status
      ? { url: apiUrl(this.base, '/admin/users'), params: usersRequestParams(this.query(), status) }
      : undefined;
  });

  private readonly providersResource = httpResource<IdentityProvider[]>(() =>
    apiUrl(this.base, '/identity-providers'),
  );
  private readonly providers = computed(() =>
    this.providersResource.hasValue() ? this.providersResource.value() : [],
  );

  protected readonly editable = computed(() => this.currentUser.can('administration', 'edit'));
  /** True while users for the address are on their way; the rows shown are older, or placeholders. */
  protected readonly loading = computed(
    () =>
      this.status() === null ||
      this.list.loading() ||
      (this.providersResource.isLoading() && !this.providersResource.hasValue()),
  );
  /** Why the users can't be shown, while nothing is on its way. */
  protected readonly loadError = computed(() => (this.loading() ? null : this.list.error()));
  protected readonly approveError = signal<unknown>(null);

  /** How many users per status match the filters, from the latest answer. */
  protected readonly counts = computed(() => this.list.pages().at(-1)?.counts ?? null);
  /** How many users match on the tab shown, on all pages; null before the first answer. */
  protected readonly total = computed(() => this.list.pages().at(-1)?.total ?? null);
  protected readonly shown = computed(() =>
    this.list.pages().reduce((count, page) => count + page.items.length, 0),
  );
  protected readonly filtered = computed(() => hasFilters(this.query()));
  /** What a link to a user's page carries, for its link back to this list. */
  protected readonly linkState = computed(() => fromUsersList(this.params()));

  protected readonly rows = computed<readonly UserRow[]>(() => {
    const pages = this.list.pages();
    if (pages.length === 0 || this.providersResource.isLoading()) {
      return this.loading() ? PLACEHOLDER_ROWS : [];
    }
    const me = this.currentUser.me();
    const providers = this.providers();
    const language = this.locale.active();
    return pages
      .flatMap((page) => page.items)
      .map((user) => ({
        id: user.id,
        name: userName(user),
        email: user.displayName && user.email ? user.email : null,
        level: `role.${userLevel(user)}`,
        provider: providerName(user.provider, providers),
        lastSignIn: dateTime(user.lastSignIn, language),
        self: user.id === me?.id,
        root: user.root,
        user,
      }));
  });

  /** Puts a change of the filters into the address. */
  private readonly changeQuery = queryChanger();
  /** The search field; its text goes into the address once typing stops. */
  protected readonly search = addressSearch(
    () => this.query().q,
    (q) => this.change({ q }, true),
  );

  /** The filter's options, translated. */
  protected readonly levelOptions = computed<readonly SelectOption[]>(() => {
    this.locale.active();
    return [
      { value: '', label: this.transloco.translate('admin.users.level.any') },
      ...USER_LEVELS.map((level) => ({
        value: level,
        label: this.transloco.translate(`role.${level}`),
      })),
    ];
  });
  protected readonly providerOptions = computed<readonly SelectOption[]>(() => {
    this.locale.active();
    return [
      { value: '', label: this.transloco.translate('admin.users.provider.any') },
      ...this.providers().map((provider) => ({
        value: provider.id,
        label: provider.displayName,
      })),
    ];
  });
  /** "Name ▴": the key, and a triangle for the direction (up: oldest first, A to Z). */
  protected readonly orderOptions = computed<readonly SelectOption[]>(() => {
    this.locale.active();
    return USER_ORDERS.map(({ sort, order }) => ({
      value: `${sort}:${order}`,
      label: this.transloco.translate('admin.users.sort.option', {
        key: this.transloco.translate(`admin.users.sort.by.${sort}`),
        order,
      }),
    }));
  });
  protected readonly orderValue = computed(() => `${this.query().sort}:${this.query().order}`);

  /** Whether the order differs from the server's default. */
  protected readonly ordered = computed(
    () => this.query().sort !== DEFAULT_ORDER.sort || this.query().order !== DEFAULT_ORDER.order,
  );
  /** Whether anything differs from the defaults, so there is something to clear. */
  protected readonly anyFilterOn = computed(() => this.filtered() || this.ordered());

  constructor() {
    void this.totals.load();
  }

  protected filterLevel(level: string): void {
    this.change({ level: (level || null) as UsersQuery['level'] });
  }

  protected filterProvider(provider: string): void {
    this.change({ provider: provider || null });
  }

  protected orderBy(value: string): void {
    const chosen = USER_ORDERS.find(({ sort, order }) => `${sort}:${order}` === value);
    if (chosen) {
      this.change({ sort: chosen.sort, order: chosen.order });
    }
  }

  /** Drops the search and the filters, and goes back to the default order; the tab stays. */
  protected clearFilters(): void {
    this.search.clear();
    this.change({ q: '', level: null, provider: null, ...DEFAULT_ORDER });
  }

  /** The tab's link: the same filters with another status. */
  protected tabParams(status: UserStatus) {
    return usersQueryParams({ status });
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
      // They now belong on the Active tab; the filters still match them.
      this.list.edit((page) => ({
        ...page,
        items: page.items.filter((item) => item.id !== saved.id),
        total: Math.max(0, page.total - 1),
        counts: {
          ...page.counts,
          pending: Math.max(0, page.counts.pending - 1),
          active: page.counts.active + 1,
        },
      }));
      void this.totals.refresh();
    } catch (error: unknown) {
      this.approveError.set(error);
    }
  });

  /** Reads the list again, e.g. after someone else changed a user. */
  protected reload(): void {
    this.approveError.set(null);
    this.list.reload();
    void this.totals.refresh();
  }

  private change(change: Partial<UsersQuery>, replaceUrl = false): void {
    this.changeQuery(usersQueryParams(change), replaceUrl);
  }
}
