import { ParamMap, Params } from '@angular/router';
import { RECORD_SEARCH_MAX_LENGTH } from '../../core/records/records';

export type PeopleSort = 'given' | 'surname';
export type SortOrder = 'asc' | 'desc';

/** The orders the list offers, each key in both directions; the first is the server's default. */
export const PEOPLE_ORDERS: readonly { readonly sort: PeopleSort; readonly order: SortOrder }[] = [
  { sort: 'given', order: 'asc' },
  { sort: 'given', order: 'desc' },
  { sort: 'surname', order: 'asc' },
  { sort: 'surname', order: 'desc' },
];
/** The order the server lists people in without `sort` and `order`. */
export const DEFAULT_ORDER = PEOPLE_ORDERS[0];
/** How many people a page holds. */
export const PEOPLE_PAGE_SIZE = 50;

/** The people list's address: `/people?q=&sort=&order=`. */
export interface PeopleQuery {
  /** The search, trimmed; empty for none. */
  readonly q: string;
  readonly sort: PeopleSort;
  readonly order: SortOrder;
}

/** The query of the list's address; values it doesn't know count as absent. */
export function readPeopleQuery(params: ParamMap): PeopleQuery {
  const pick = <T extends string>(key: string, values: readonly T[]): T | null => {
    const value = params.get(key);
    return values.find((known) => known === value) ?? null;
  };
  return {
    q: (params.get('q') ?? '').trim().slice(0, RECORD_SEARCH_MAX_LENGTH),
    sort: pick<PeopleSort>('sort', ['given', 'surname']) ?? DEFAULT_ORDER.sort,
    order: pick<SortOrder>('order', ['asc', 'desc']) ?? DEFAULT_ORDER.order,
  };
}

export function samePeopleQuery(a: PeopleQuery, b: PeopleQuery): boolean {
  return a.q === b.q && a.sort === b.sort && a.order === b.order;
}

/** Query parameters that put a change into the address: defaults and empty values become null. */
export function peopleQueryParams(change: Partial<PeopleQuery>): Params {
  const params: Params = {};
  if ('q' in change) {
    params['q'] = change.q || null;
  }
  if ('sort' in change) {
    params['sort'] = change.sort === DEFAULT_ORDER.sort ? null : change.sort;
  }
  if ('order' in change) {
    params['order'] = change.order === DEFAULT_ORDER.order ? null : change.order;
  }
  return params;
}

/** Whether the order differs from the server's default. */
export function isOrdered(query: PeopleQuery): boolean {
  return query.sort !== DEFAULT_ORDER.sort || query.order !== DEFAULT_ORDER.order;
}

/** The query parameters of `GET /people` for the first page. */
export function peopleRequestParams(query: PeopleQuery): Record<string, string | number> {
  const params: Record<string, string | number> = { limit: PEOPLE_PAGE_SIZE };
  if (query.q) {
    params['q'] = query.q;
  }
  if (query.sort !== DEFAULT_ORDER.sort) {
    params['sort'] = query.sort;
  }
  if (query.order !== DEFAULT_ORDER.order) {
    params['order'] = query.order;
  }
  return params;
}

/** History state of a page opened from the list: the list's query, for the link back. */
export interface FromPeopleList {
  readonly peopleList: Readonly<Record<string, string | null>>;
}

/** The history state that carries the list's query along to a person's page. */
export function fromPeopleList(params: ParamMap): FromPeopleList {
  return { peopleList: Object.fromEntries(params.keys.map((key) => [key, params.get(key)])) };
}

/** The list's query parameters in a page's history state, if it came from the list. */
export function peopleListParams(state: unknown): Params | null {
  const params = (state as Partial<FromPeopleList> | null)?.peopleList;
  if (typeof params !== 'object' || params === null) {
    return null;
  }
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => typeof value === 'string'),
  ) as Params;
}

/** History state of the list after a person was deleted, so it can say who. */
export interface PersonDeleted {
  readonly deletedPerson: { readonly name: string; readonly unlinked: number };
}

/** Who was deleted, from the list's history state; null when nobody was. */
export function deletedPerson(state: unknown): PersonDeleted['deletedPerson'] | null {
  const deleted = (state as Partial<PersonDeleted> | null)?.deletedPerson;
  return typeof deleted?.name === 'string' && typeof deleted.unlinked === 'number' ? deleted : null;
}
