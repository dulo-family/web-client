import { ParamMap, Params } from '@angular/router';
import { EVENT_TYPES, EventType } from '../../core/records/records';

export type EventSort = 'date' | 'created';
export type SortOrder = 'asc' | 'desc';

/** The orders the list offers; the first is the server's default. */
export const EVENT_ORDERS: readonly { readonly sort: EventSort; readonly order: SortOrder }[] = [
  { sort: 'date', order: 'asc' },
  { sort: 'date', order: 'desc' },
  { sort: 'created', order: 'desc' },
  { sort: 'created', order: 'asc' },
];
/** The order the server lists events in without `sort` and `order`: by date, earliest first. */
export const DEFAULT_ORDER = EVENT_ORDERS[0];
/** How many events a page holds. */
export const EVENTS_PAGE_SIZE = 50;

/** The events list's address: `/events?person=&place=&type=&sort=&order=`. */
export interface EventsQuery {
  /** Only the person's events (with those of the families they are a partner in); null for all. */
  readonly person: string | null;
  /** Only the events at the place itself; null for all. */
  readonly place: string | null;
  readonly type: EventType | null;
  readonly sort: EventSort;
  readonly order: SortOrder;
}

/** The query of the list's address; values it doesn't know count as absent. */
export function readEventsQuery(params: ParamMap): EventsQuery {
  const pick = <T extends string>(key: string, values: readonly T[]): T | null => {
    const value = params.get(key);
    return values.find((known) => known === value) ?? null;
  };
  return {
    person: params.get('person')?.trim() || null,
    place: params.get('place')?.trim() || null,
    type: pick<EventType>('type', EVENT_TYPES),
    sort: pick<EventSort>('sort', ['date', 'created']) ?? DEFAULT_ORDER.sort,
    order: pick<SortOrder>('order', ['asc', 'desc']) ?? DEFAULT_ORDER.order,
  };
}

export function sameEventsQuery(a: EventsQuery, b: EventsQuery): boolean {
  return (
    a.person === b.person &&
    a.place === b.place &&
    a.type === b.type &&
    a.sort === b.sort &&
    a.order === b.order
  );
}

/** Query parameters that put a change into the address: defaults and empty values become null. */
export function eventsQueryParams(change: Partial<EventsQuery>): Params {
  const params: Params = {};
  for (const key of ['person', 'place', 'type'] as const) {
    if (key in change) {
      params[key] = change[key] || null;
    }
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
export function isOrdered(query: EventsQuery): boolean {
  return query.sort !== DEFAULT_ORDER.sort || query.order !== DEFAULT_ORDER.order;
}

/** Whether a filter narrows the list. */
export function isFiltered(query: EventsQuery): boolean {
  return query.person !== null || query.place !== null || query.type !== null;
}

/** The query parameters of `GET /events` for the first page. */
export function eventsRequestParams(query: EventsQuery): Record<string, string | number> {
  const params: Record<string, string | number> = { limit: EVENTS_PAGE_SIZE };
  if (query.person) {
    params['person'] = query.person;
  }
  if (query.place) {
    params['place'] = query.place;
  }
  if (query.type) {
    params['type'] = query.type;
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
export interface FromEventsList {
  readonly eventsList: Readonly<Record<string, string | null>>;
}

/** The history state that carries the list's query along to an event's page. */
export function fromEventsList(params: ParamMap): FromEventsList {
  return { eventsList: Object.fromEntries(params.keys.map((key) => [key, params.get(key)])) };
}

/** The list's query parameters in a page's history state, if it came from the list. */
export function eventsListParams(state: unknown): Params | null {
  const params = (state as Partial<FromEventsList> | null)?.eventsList;
  if (typeof params !== 'object' || params === null) {
    return null;
  }
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => typeof value === 'string'),
  ) as Params;
}

/** History state of the list after an event was deleted, so it can say which ("Birth, 1890"). */
export interface EventDeleted {
  readonly deletedEvent: { readonly label: string };
}

/** Which event was deleted, from the list's history state; null when none was. */
export function deletedEvent(state: unknown): string | null {
  const deleted = (state as Partial<EventDeleted> | null)?.deletedEvent;
  return typeof deleted?.label === 'string' ? deleted.label : null;
}
