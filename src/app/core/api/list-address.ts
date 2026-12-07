import { DestroyRef, InjectionToken, Signal, inject, linkedSignal } from '@angular/core';
import { ActivatedRoute, Params, Router } from '@angular/router';

/** How long after the last keystroke a list's search goes into the address. */
export const SEARCH_DELAY = new InjectionToken<number>('SEARCH_DELAY', {
  providedIn: 'root',
  factory: () => 300,
});

/**
 * Puts changes of a list's filters into the page's address: each key's new value, or null to
 * drop it. A change builds on the address a change still on its way leads to, rather than the
 * current one, so two quick changes (a filter while the search is pending, say) don't undo each
 * other. Create it in an injection context, e.g. a field.
 */
export function queryChanger(): (change: Params, replaceUrl?: boolean) => void {
  const router = inject(Router);
  const route = inject(ActivatedRoute);
  let pending: Params | null = null;
  return (change, replaceUrl = false) => {
    const merged: Params = { ...(pending ?? route.snapshot.queryParams) };
    for (const [key, value] of Object.entries(change)) {
      if (value === null) {
        delete merged[key];
      } else {
        merged[key] = value;
      }
    }
    pending = merged;
    void router.navigate([], { relativeTo: route, queryParams: merged, replaceUrl }).finally(() => {
      if (pending === merged) {
        pending = null;
      }
    });
  };
}

/** A list's search field, whose text goes into the address once typing stops. */
export interface AddressSearch {
  /** The text as typed; it follows the address when that changes otherwise (Back, Clear filters). */
  readonly text: Signal<string>;
  /** Takes a keystroke; `SEARCH_DELAY` after the last one, the trimmed text is sent. */
  type(text: string): void;
  /** Empties the field, also of text not sent yet. */
  clear(): void;
}

/**
 * The search field of a list: `q` reads the search in the address, `send` puts a new one there
 * (usually with `replaceUrl`). Create it in an injection context, e.g. a field.
 */
export function addressSearch(q: () => string, send: (q: string) => void): AddressSearch {
  const delay = inject(SEARCH_DELAY);
  /** The search last sent from the field, until the address has it. */
  let sent: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const text = linkedSignal<string, string>({
    source: q,
    computation: (value, previous) => {
      if (previous !== undefined && previous.source === value) {
        // The same search, read again (another filter changed): what was typed stays.
        return previous.value;
      }
      const typed = previous !== undefined && value === sent;
      sent = null;
      return typed ? previous.value : value;
    },
  });
  inject(DestroyRef).onDestroy(() => clearTimeout(timer));

  return {
    text: text.asReadonly(),
    type(value: string): void {
      text.set(value);
      clearTimeout(timer);
      timer = setTimeout(() => {
        const trimmed = value.trim();
        if (trimmed !== q()) {
          sent = trimmed;
          send(trimmed);
        }
      }, delay);
    },
    clear(): void {
      clearTimeout(timer);
      text.set('');
    },
  };
}
