import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL, AdminUser, Schemas, apiUrl } from '../../../core/api/api';
import { AuthService } from '../../../core/auth/auth.service';

/**
 * The users (`GET /admin/users`), shared by Administration → Users and the navigation's count of
 * users waiting for approval. The shell reads it again on every page change, for users who may
 * view the administration; changes made here go in with `replace()`, so the count follows at
 * once. It belongs to the sign-in that read it, like `CurrentUser`.
 *
 * The server answers in pages; until the list gets its filters and pages (#56), this reads one
 * page of the largest size, which holds every user of a family.
 */
/** The largest page `GET /admin/users` answers. */
export const USERS_PAGE_SIZE = 200;

@Injectable({ providedIn: 'root' })
export class UserList {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly auth = inject(AuthService);

  private readonly state = signal<{
    readonly userId: string;
    readonly users: readonly AdminUser[];
  } | null>(null);
  private readonly pendingFor = signal<string | null>(null);
  private pending: Promise<void> | null = null;

  /** The users, oldest first; null until read for the current sign-in. */
  readonly users = computed(() => {
    const state = this.state();
    return state && state.userId === this.auth.userId() ? state.users : null;
  });
  /** True while the list is being read. */
  readonly loading = computed(() => {
    const userId = this.auth.userId();
    return userId !== null && this.pendingFor() === userId;
  });
  /** The last failure to read the list, cleared by the next answer. */
  readonly error = signal<unknown>(null);
  /** How many users wait for approval. */
  readonly waiting = computed(
    () => this.users()?.filter((user) => user.status === 'pending').length ?? 0,
  );

  /** Reads the list again; a read already on its way for this sign-in is shared. */
  load(): Promise<void> {
    const userId = this.auth.userId();
    if (userId === null) {
      return Promise.resolve();
    }
    if (this.pending && this.pendingFor() === userId) {
      return this.pending;
    }
    const request: Promise<void> = firstValueFrom(
      this.http.get<Schemas['UserPageResponse']>(apiUrl(this.base, '/admin/users'), {
        params: { limit: USERS_PAGE_SIZE },
      }),
    )
      .then(
        (page) => {
          this.state.set({ userId, users: page.items });
          this.error.set(null);
        },
        (error: unknown) => this.error.set(error),
      )
      .finally(() => {
        if (this.pending === request) {
          this.pending = null;
          this.pendingFor.set(null);
        }
      });
    this.pending = request;
    this.pendingFor.set(userId);
    return request;
  }

  /** Puts a user as the server answered a change into the list, if it is there. */
  replace(user: AdminUser): void {
    this.state.update((state) =>
      state ? { ...state, users: state.users.map((u) => (u.id === user.id ? user : u)) } : state,
    );
  }
}
