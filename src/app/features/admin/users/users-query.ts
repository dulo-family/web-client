import { Params, ParamMap } from '@angular/router';
import { AdminUser } from '../../../core/api/api';
import { ACCESS_LEVELS, AccessLevel, NO_ACCESS } from '../../../core/users/users';

export type UserStatus = AdminUser['status'];
export type UserLevel = AccessLevel | typeof NO_ACCESS;
export type UserSort = 'first-sign-in' | 'name' | 'last-sign-in';
export type SortOrder = 'asc' | 'desc';

/** The status tabs, those waiting for approval first: they are the ones who need something. */
export const USER_STATUSES: readonly UserStatus[] = ['pending', 'active', 'disabled'];
/** The levels the list can be filtered by, from none to the most. */
export const USER_LEVELS: readonly UserLevel[] = [NO_ACCESS, ...ACCESS_LEVELS];
/** The orders the list offers, each key in both directions; the first is the server's default. */
export const USER_ORDERS: readonly { readonly sort: UserSort; readonly order: SortOrder }[] = [
  { sort: 'first-sign-in', order: 'asc' },
  { sort: 'first-sign-in', order: 'desc' },
  { sort: 'name', order: 'asc' },
  { sort: 'name', order: 'desc' },
  { sort: 'last-sign-in', order: 'desc' },
  { sort: 'last-sign-in', order: 'asc' },
];
/** How many users a page holds. */
export const USERS_PAGE_SIZE = 50;
/** The longest search the server takes. */
export const USER_SEARCH_MAX_LENGTH = 100;

/** The users list's address: `/admin/users?status=&q=&level=&provider=&sort=&order=`. */
export interface UsersQuery {
  /** Null when the address has none: the list then opens on the users waiting, if any. */
  readonly status: UserStatus | null;
  /** The search, trimmed; empty for none. */
  readonly q: string;
  readonly level: UserLevel | null;
  readonly provider: string | null;
  readonly sort: UserSort;
  readonly order: SortOrder;
}

/** The order the server lists users in without `sort` and `order`. */
export const DEFAULT_ORDER = USER_ORDERS[0];

/** The query of the list's address; values it doesn't know count as absent. */
export function readUsersQuery(params: ParamMap): UsersQuery {
  const pick = <T extends string>(key: string, values: readonly T[]): T | null => {
    const value = params.get(key);
    return values.find((known) => known === value) ?? null;
  };
  return {
    status: pick('status', USER_STATUSES),
    q: (params.get('q') ?? '').trim().slice(0, USER_SEARCH_MAX_LENGTH),
    level: pick('level', USER_LEVELS),
    provider: params.get('provider') || null,
    sort: pick('sort', ['first-sign-in', 'name', 'last-sign-in']) ?? DEFAULT_ORDER.sort,
    order: pick('order', ['asc', 'desc']) ?? DEFAULT_ORDER.order,
  };
}

export function sameUsersQuery(a: UsersQuery, b: UsersQuery): boolean {
  return (Object.keys(a) as (keyof UsersQuery)[]).every((key) => a[key] === b[key]);
}

/**
 * Query parameters for the router (`queryParamsHandling: 'merge'`) that put a change into the
 * address: defaults and empty values become null, which leaves them out.
 */
export function usersQueryParams(change: Partial<UsersQuery>): Params {
  const params: Params = {};
  for (const [key, value] of Object.entries(change)) {
    params[key] = value || null;
  }
  if ('sort' in change && change.sort === DEFAULT_ORDER.sort) {
    params['sort'] = null;
  }
  if ('order' in change && change.order === DEFAULT_ORDER.order) {
    params['order'] = null;
  }
  return params;
}

/** Whether the list is narrowed by more than its status. */
export function hasFilters(query: UsersQuery): boolean {
  return query.q !== '' || query.level !== null || query.provider !== null;
}

/** The query parameters of `GET /admin/users` for the first page of a status tab. */
export function usersRequestParams(
  query: UsersQuery,
  status: UserStatus,
): Record<string, string | number> {
  const params: Record<string, string | number> = { status, limit: USERS_PAGE_SIZE };
  if (query.q) {
    params['q'] = query.q;
  }
  if (query.level) {
    params['level'] = query.level;
  }
  if (query.provider) {
    params['provider'] = query.provider;
  }
  if (query.sort !== DEFAULT_ORDER.sort) {
    params['sort'] = query.sort;
  }
  if (query.order !== DEFAULT_ORDER.order) {
    params['order'] = query.order;
  }
  return params;
}

/**
 * History state a link from the list to a user's page carries: the list's query parameters, so
 * the page's link back returns to the same tab, search, filters and order.
 */
export interface FromUsersList {
  readonly usersList: Params;
}

export function fromUsersList(params: ParamMap): FromUsersList {
  return { usersList: Object.fromEntries(params.keys.map((key) => [key, params.get(key)])) };
}

/** The list's query parameters in a page's history state, if it came from the list. */
export function usersListParams(state: unknown): Params | null {
  const params = (state as Partial<FromUsersList> | null)?.usersList;
  if (typeof params !== 'object' || params === null) {
    return null;
  }
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => typeof value === 'string'),
  ) as Params;
}
