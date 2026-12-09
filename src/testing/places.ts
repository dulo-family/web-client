import {
  Place,
  PlacePage,
  PlaceSummary,
  PlaceWithRelated,
  Related,
} from '../app/core/records/records';
import { noRelated } from './people';

function place(
  id: string,
  name: string,
  type: Place['type'],
  enclosedBy: string | null = null,
  coordinates: Place['coordinates'] = null,
): Place {
  return { id, name, type, enclosedBy, coordinates, version: 1 };
}

export const FRANCE = place('pl-france', 'France', 'country');
export const AURA = place('pl-aura', 'Auvergne-Rhône-Alpes', 'region', FRANCE.id);
export const LYON = place('pl-lyon', 'Lyon', 'city', AURA.id, {
  latitude: 45.764,
  longitude: 4.8357,
});
export const LOYASSE = place('pl-loyasse', 'Cimetière de Loyasse', 'cemetery', LYON.id);
export const MEXICO = place('pl-mexico', 'México', 'country');
export const JALISCO = place('pl-jalisco', 'Jalisco', 'region', MEXICO.id);
export const GUADALAJARA = place('pl-guadalajara', 'Guadalajara', 'city', JALISCO.id, {
  latitude: 20.6767,
  longitude: -103.3475,
});
export const PERUSHTITSA = place('pl-perushtitsa', 'Перущица', 'town');
/** Has no level: it may lie in any place and hold any. */
export const ELLIS_ISLAND = place('pl-ellis', 'Ellis Island', 'other');

export const PLACES: Place[] = [
  FRANCE,
  AURA,
  LYON,
  LOYASSE,
  MEXICO,
  JALISCO,
  GUADALAJARA,
  PERUSHTITSA,
  ELLIS_ISLAND,
];

export function placeSummary(place: Place): PlaceSummary {
  return {
    id: place.id,
    name: place.name,
    type: place.type,
    customType: place.customType ?? null,
    enclosedBy: place.enclosedBy,
    deleted: false,
  };
}

/** A `related` that names the places the given ones lie in, up to the outermost, as the server does. */
export function relatedPlaces(...places: Place[]): Related {
  const related = noRelated();
  for (const start of places) {
    let id = start.enclosedBy;
    while (id) {
      const larger = PLACES.find((known) => known.id === id);
      if (!larger) {
        break;
      }
      related.places[larger.id] = placeSummary(larger);
      id = larger.enclosedBy;
    }
  }
  return related;
}

/** A page of `GET /places`, its `related` naming where the items lie. */
export function placesPage(
  items: Place[],
  next: string | null = null,
  total = items.length,
): PlacePage {
  return { items, next, related: relatedPlaces(...items), total };
}

/** A place as `GET /places/{id}` answers. */
export function placeWithRelated(place: Place): PlaceWithRelated {
  return { ...place, related: relatedPlaces(place) };
}
