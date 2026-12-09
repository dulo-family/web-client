import { ParamMap, Params } from '@angular/router';
import { PLACE_TYPES, PlaceType, RECORD_SEARCH_MAX_LENGTH } from '../../core/records/records';

export type SortOrder = 'asc' | 'desc';

/** The order the server lists places in without `order`: by name, A to Z. */
export const DEFAULT_ORDER: SortOrder = 'asc';
export const PLACE_ORDERS: readonly SortOrder[] = ['asc', 'desc'];
/** How many places a page holds. */
export const PLACES_PAGE_SIZE = 50;

/** The places list's address: `/places?q=&order=`. */
export interface PlacesQuery {
  /** The search, trimmed; empty for none. */
  readonly q: string;
  readonly order: SortOrder;
}

/** The query of the list's address; values it doesn't know count as absent. */
export function readPlacesQuery(params: ParamMap): PlacesQuery {
  const order = params.get('order');
  return {
    q: (params.get('q') ?? '').trim().slice(0, RECORD_SEARCH_MAX_LENGTH),
    order: PLACE_ORDERS.find((known) => known === order) ?? DEFAULT_ORDER,
  };
}

export function samePlacesQuery(a: PlacesQuery, b: PlacesQuery): boolean {
  return a.q === b.q && a.order === b.order;
}

/** Query parameters that put a change into the address: defaults and empty values become null. */
export function placesQueryParams(change: Partial<PlacesQuery>): Params {
  const params: Params = {};
  if ('q' in change) {
    params['q'] = change.q || null;
  }
  if ('order' in change) {
    params['order'] = change.order === DEFAULT_ORDER ? null : change.order;
  }
  return params;
}

/** The query parameters of `GET /places` for the first page. */
export function placesRequestParams(query: PlacesQuery): Record<string, string | number> {
  const params: Record<string, string | number> = { limit: PLACES_PAGE_SIZE };
  if (query.q) {
    params['q'] = query.q;
  }
  if (query.order !== DEFAULT_ORDER) {
    params['order'] = query.order;
  }
  return params;
}

/** History state of a page opened from the list: the list's query, for the link back. */
export interface FromPlacesList {
  readonly placesList: Readonly<Record<string, string | null>>;
}

/** The history state that carries the list's query along to a place's page. */
export function fromPlacesList(params: ParamMap): FromPlacesList {
  return { placesList: Object.fromEntries(params.keys.map((key) => [key, params.get(key)])) };
}

/** The list's query parameters in a page's history state, if it came from the list. */
export function placesListParams(state: unknown): Params | null {
  const params = (state as Partial<FromPlacesList> | null)?.placesList;
  if (typeof params !== 'object' || params === null) {
    return null;
  }
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => typeof value === 'string'),
  ) as Params;
}

/** History state of the list after a place was deleted, so it can say which ("City Lyon"). */
export interface PlaceDeleted {
  readonly deletedPlace: {
    readonly name: string;
    readonly type: PlaceType;
    readonly customType?: string | null;
    readonly unlinked: number;
  };
}

/** Which place was deleted, from the list's history state; null when none was. */
export function deletedPlace(state: unknown): PlaceDeleted['deletedPlace'] | null {
  const deleted = (state as Partial<PlaceDeleted> | null)?.deletedPlace;
  return typeof deleted?.name === 'string' &&
    PLACE_TYPES.includes(deleted.type) &&
    typeof deleted.unlinked === 'number'
    ? deleted
    : null;
}
