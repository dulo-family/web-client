import { HttpClient, httpResource } from '@angular/common/http';
import { Signal, computed, inject, linkedSignal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Action, action } from '../../ui/action/action';

/** A page as the server's lists answer: `{ items, next }`, plus whatever else the list adds. */
export interface ListPage {
  readonly items: readonly unknown[];
  /** The cursor of the next page (`after`); null or absent on the last one. */
  readonly next?: string | null;
}

/** Which list to read: its URL and the query parameters of its filters, sort and page size. */
export interface ListRequest {
  readonly url: string;
  readonly params: Readonly<Record<string, string | number>>;
}

export interface PagedList<P extends ListPage> {
  /**
   * The pages read so far, the first one first. While the first page of a new request is on its
   * way, the previous request's pages stay, so the list keeps its shape; empty before any.
   */
  readonly pages: Signal<readonly P[]>;
  /** True while the first page of the current request is on its way. */
  readonly loading: Signal<boolean>;
  /** Why the first page couldn't be read; null otherwise. */
  readonly error: Signal<unknown>;
  /** Whether the server has another page. */
  readonly hasMore: Signal<boolean>;
  /** Reads the next page and adds it to `pages`. */
  readonly more: Action;
  /** Why the next page couldn't be read; cleared by the next try and by a new request. */
  readonly moreError: Signal<unknown>;
  /** Reads the first page again (and drops the pages after it). */
  reload(): void;
  /** Changes the pages held, e.g. to take out an item that no longer belongs to the list. */
  edit(change: (page: P) => P): void;
}

/**
 * A list the server answers in pages (`?limit=&after=` → `{ items, next }`). `request` says which
 * list to read, usually from the page's address; whenever it changes, the first page is read
 * again. Returning `undefined` waits. Create it in an injection context, e.g. a field.
 */
export function pagedList<P extends ListPage>(
  request: () => ListRequest | undefined,
): PagedList<P> {
  const http = inject(HttpClient);
  const current = computed(request, { equal: sameRequest });
  const first = httpResource<P>(() => {
    const value = current();
    return value && { url: value.url, params: { ...value.params } };
  });
  const answer = computed(() => (first.hasValue() ? first.value() : undefined));
  const pages = linkedSignal<P | undefined, readonly P[]>({
    source: answer,
    computation: (page, previous) => (page ? [page] : (previous?.value ?? [])),
  });
  const moreError = linkedSignal<ListRequest | undefined, unknown>({
    source: current,
    computation: () => null,
  });

  const more = action(async () => {
    const from = untracked(answer);
    const next = untracked(pages).at(-1)?.next;
    const value = untracked(current);
    if (!from || !next || !value) {
      return;
    }
    moreError.set(null);
    try {
      const page = await firstValueFrom(
        http.get<P>(value.url, { params: { ...value.params, after: next } }),
      );
      // Only while the list is still the one this page belongs to.
      if (untracked(answer) === from) {
        pages.update((shown) => [...shown, page]);
      }
    } catch (error: unknown) {
      if (untracked(answer) === from) {
        moreError.set(error);
      }
    }
  });

  return {
    pages: pages.asReadonly(),
    loading: computed(() => first.isLoading()),
    error: computed(() => first.error() ?? null),
    hasMore: computed(() => Boolean(pages().at(-1)?.next)),
    more,
    moreError: moreError.asReadonly(),
    reload: () => first.reload(),
    edit: (change) => pages.update((shown) => shown.map(change)),
  };
}

function sameRequest(a: ListRequest | undefined, b: ListRequest | undefined): boolean {
  if (!a || !b) {
    return a === b;
  }
  const keys = Object.keys(a.params);
  return (
    a.url === b.url &&
    keys.length === Object.keys(b.params).length &&
    keys.every((key) => a.params[key] === b.params[key])
  );
}
