import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL, Schemas, apiUrl } from '../../../core/api/api';
import { AuthService } from '../../../core/auth/auth.service';

export type UserCounts = Schemas['UserCounts'];

/**
 * How many users there are per status, without filters: `counts` of an unfiltered
 * `GET /admin/users` (one item, which is ignored). The navigation shows those waiting for approval,
 * and the users list opens on them when there are any. The shell reads it again on every page
 * change (not on changes of a page's filters), for users who may view the administration, and
 * pages that change a user's status read it again at once. It belongs to the sign-in that read it,
 * like `CurrentUser`.
 */
@Injectable({ providedIn: 'root' })
export class UserTotals {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly auth = inject(AuthService);

  private readonly state = signal<{
    readonly userId: string;
    readonly counts: UserCounts;
  } | null>(null);
  private readonly pendingFor = signal<string | null>(null);
  private pending: Promise<void> | null = null;

  /** The counts; null until read for the current sign-in. */
  readonly counts = computed(() => {
    const state = this.state();
    return state && state.userId === this.auth.userId() ? state.counts : null;
  });
  /** True while the counts are being read. */
  readonly loading = computed(() => {
    const userId = this.auth.userId();
    return userId !== null && this.pendingFor() === userId;
  });
  /** The last failure to read the counts, cleared by the next answer. */
  readonly error = signal<unknown>(null);
  /** How many users wait for approval. */
  readonly waiting = computed(() => this.counts()?.pending ?? 0);

  /** Reads the counts again; a read already on its way for this sign-in is shared. */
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
        params: { limit: 1 },
      }),
    )
      .then(
        (page) => {
          this.state.set({ userId, counts: page.counts });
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

  /**
   * Reads the counts after a change of a user's status: unlike `load()`, it doesn't share a read
   * already on its way, which may have been answered before the change.
   */
  refresh(): Promise<void> {
    const pending = this.pending;
    return pending ? pending.then(() => this.load()) : this.load();
  }
}
