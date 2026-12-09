import { PLACE_TYPES, PlaceSummary, PlaceType, Related } from './records';

/**
 * How large a place of each type is, the largest first. A place lies only in places of a level
 * above its own (user decision): a city in a municipality, county, region or country (Bulgaria's
 * град › община › област, a US city › county › state), a cemetery in an address, a city or
 * anything larger. `other` has no level: it may lie in any place and hold any.
 */
const PLACE_LEVELS: Readonly<Partial<Record<PlaceType, number>>> = {
  country: 1,
  region: 2,
  county: 3,
  municipality: 4,
  city: 5,
  town: 5,
  village: 5,
  parish: 5,
  address: 6,
  building: 7,
  cemetery: 7,
};

/** Whether a place of `type` may lie in a place of type `larger`; any may, while `type` is null. */
export function canLieIn(type: PlaceType | null, larger: PlaceType): boolean {
  const level = type ? PLACE_LEVELS[type] : undefined;
  const above = PLACE_LEVELS[larger];
  return level === undefined || above === undefined || above < level;
}

/**
 * The types of the places a place of `type` may lie in, the largest first and `other` last; null
 * when it may lie in any (no type chosen yet, or `other`).
 */
export function enclosingTypes(type: PlaceType | null): readonly PlaceType[] | null {
  if (!type || PLACE_LEVELS[type] === undefined) {
    return null;
  }
  return PLACE_TYPES.filter((larger) => canLieIn(type, larger));
}

/** The most places a chain follows, so a loop in the data can't hang the page. */
const CHAIN_MAX = 50;

/**
 * The places a place lies in, the nearest first, from an answer's `related` (which holds them up
 * to the outermost). It stops at a place the answer doesn't name.
 */
export function placeChain(
  place: { readonly enclosedBy?: string | null },
  related: Related,
): readonly PlaceSummary[] {
  const chain: PlaceSummary[] = [];
  let id = place.enclosedBy;
  while (id && chain.length < CHAIN_MAX) {
    const larger: PlaceSummary | undefined = related.places[id];
    if (!larger || chain.includes(larger)) {
      break;
    }
    chain.push(larger);
    id = larger.enclosedBy;
  }
  return chain;
}

/** Whether `place` lies in the place `id`, directly or further out, as `related` tells. */
export function liesIn(
  place: { readonly enclosedBy?: string | null },
  id: string,
  related: Related,
): boolean {
  return place.enclosedBy === id || placeChain(place, related).some((larger) => larger.id === id);
}
