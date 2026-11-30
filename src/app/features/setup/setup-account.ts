import { httpResource } from '@angular/common/http';
import { Signal, computed, effect, inject } from '@angular/core';
import { API_BASE_URL, Me, apiUrl } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { SetupAccount, SetupStore } from './setup.store';

export interface SetupAccountState {
  /** The signed-in account, or null while unknown. */
  readonly account: Signal<SetupAccount | null>;
  /** Its display name, else email, else id. */
  readonly name: Signal<string | null>;
  /** True while `/me` is being asked. */
  readonly loading: Signal<boolean>;
}

/**
 * The account that is setting up, for a step's template. It comes from the setup store when the
 * store knows it for the current sign-in; otherwise it asks `/me` once and remembers the answer,
 * so the next steps (and reloads) don't ask again. Call it in an injection context.
 */
export function injectSetupAccount(): SetupAccountState {
  const store = inject(SetupStore);
  const auth = inject(AuthService);
  const base = inject(API_BASE_URL);
  const me = httpResource<Me>(() =>
    auth.signedIn() && !store.account() ? apiUrl(base, '/me') : undefined,
  );
  effect(() => {
    if (me.hasValue()) {
      store.rememberAccount(me.value());
    }
  });
  return {
    account: store.account,
    name: computed(() => {
      const account = store.account();
      return account ? (account.displayName ?? account.email ?? account.id) : null;
    }),
    loading: me.isLoading,
  };
}
