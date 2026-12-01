import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL, Me, apiUrl } from '../api/api';
import { AuthService } from './auth.service';

/** What a permission allows on a feature, as the server's `FeatureAccess` lists it. */
export type Access = 'view' | 'create' | 'edit' | 'delete';

/** Whether `me` may do `access` on `feature`: only active accounts, as the server's permissions say. */
export function canAccess(me: Me | null, feature: string, access: Access): boolean {
  return (
    me?.status === 'active' &&
    me.permissions.some(
      (permission) => permission.feature === feature && permission.access.includes(access),
    )
  );
}

/**
 * The signed-in user (`GET /me`), asked once per sign-in and shared by the whole app. The answer
 * belongs to the access token's subject: after a sign-in as someone else it is asked again. The
 * client only uses it to show or hide what the user can't use; the server decides.
 */
@Injectable({ providedIn: 'root' })
export class CurrentUser {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly auth = inject(AuthService);

  private readonly state = signal<{ readonly userId: string; readonly me: Me } | null>(null);
  private readonly pendingFor = signal<string | null>(null);
  private pending: Promise<Me | null> | null = null;

  /** The current user, or null while unknown (not asked yet, loading, failed or signed out). */
  readonly me = computed(() => {
    const state = this.state();
    return state && state.userId === this.auth.userId() ? state.me : null;
  });
  /** True while `/me` is being asked for the current sign-in. */
  readonly loading = computed(() => {
    const userId = this.auth.userId();
    return userId !== null && this.pendingFor() === userId;
  });
  /** The last failure to ask, cleared by the next answer. */
  readonly error = signal<unknown>(null);
  /** Display name, else email, else id. */
  readonly name = computed(() => {
    const me = this.me();
    return me ? (me.displayName ?? me.email ?? me.id) : null;
  });

  /** Whether the user may do `access` on `feature`; false while unknown. Reactive. */
  can(feature: string, access: Access): boolean {
    return canAccess(this.me(), feature, access);
  }

  /** The current user, asked only when not known for this sign-in; null when signed out or failed. */
  load(): Promise<Me | null> {
    const userId = this.auth.userId();
    if (userId === null) {
      return Promise.resolve(null);
    }
    const state = this.state();
    if (state?.userId === userId) {
      return Promise.resolve(state.me);
    }
    if (this.pending && this.pendingFor() === userId) {
      return this.pending;
    }
    return this.fetch(userId);
  }

  /** Asks again, e.g. after an administrator may have changed the account. */
  reload(): Promise<Me | null> {
    const userId = this.auth.userId();
    return userId === null ? Promise.resolve(null) : this.fetch(userId);
  }

  private fetch(userId: string): Promise<Me | null> {
    const request: Promise<Me | null> = firstValueFrom(this.http.get<Me>(apiUrl(this.base, '/me')))
      .then(
        (me) => {
          this.state.set({ userId, me });
          this.error.set(null);
          return me;
        },
        (error: unknown) => {
          this.error.set(error);
          return null;
        },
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
}
