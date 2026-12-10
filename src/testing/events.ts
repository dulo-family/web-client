import {
  Event,
  EventPage,
  EventWithRelated,
  FamilySummary,
  Person,
  PersonSummary,
  Related,
} from '../app/core/records/records';
import { FRANCOIS, IVAN, JOHN, LUCIA, noRelated } from './people';
import { LYON, PERUSHTITSA, placeSummary, relatedPlaces } from './places';

export function personSummary(person: Person): PersonSummary {
  return { id: person.id, names: person.names, sex: person.sex, deleted: false };
}

/** Lucía and François, married. */
export const DUBOIS_FAMILY: FamilySummary = {
  id: 'f-dubois',
  partners: [LUCIA.id, FRANCOIS.id],
  relationshipType: 'married',
  deleted: false,
};

/** Their marriage in Lyon, John a witness: the partners take part through the family. */
export const MARRIAGE: Event = {
  id: 'e-marriage',
  type: 'marriage',
  customType: null,
  date: {
    modifier: 'exact',
    start: { year: 1912, month: 6, day: 12 },
    end: null,
    text: '12 juin 1912',
  },
  place: LYON.id,
  family: DUBOIS_FAMILY.id,
  description: 'Civil and church wedding on the same day.',
  participants: [{ person: JOHN.id, role: 'witness' }],
  version: 3,
};

/** Иван's birth in Перущица, about 1890. */
export const BIRTH: Event = {
  id: 'e-birth',
  type: 'birth',
  customType: null,
  date: { modifier: 'about', start: { year: 1890 }, end: null, text: null },
  place: PERUSHTITSA.id,
  family: null,
  description: null,
  participants: [{ person: IVAN.id, role: 'principal' }],
  version: 1,
};

/** A census without a date, place or anyone named. */
export const CENSUS: Event = {
  id: 'e-census',
  type: 'custom',
  customType: 'Census',
  date: null,
  place: null,
  family: null,
  description: null,
  participants: [],
  version: 1,
};

/** The `related` of these events, as the server names what they link to. */
export function relatedTo(...events: Event[]): Related {
  const related = noRelated();
  const people = [LUCIA, FRANCOIS, JOHN, IVAN];
  for (const event of events) {
    const places = [LYON, PERUSHTITSA].filter((place) => place.id === event.place);
    for (const place of places) {
      related.places[place.id] = placeSummary(place);
      Object.assign(related.places, relatedPlaces(place).places);
    }
    if (event.family === DUBOIS_FAMILY.id) {
      related.families[DUBOIS_FAMILY.id] = DUBOIS_FAMILY;
      for (const id of DUBOIS_FAMILY.partners) {
        const person = people.find((p) => p.id === id);
        if (person) {
          related.people[id] = personSummary(person);
        }
      }
    }
    for (const { person: id } of event.participants) {
      const person = people.find((p) => p.id === id);
      if (person) {
        related.people[id] = personSummary(person);
      }
    }
  }
  return related;
}

export function eventsPage(
  items: Event[],
  next: string | null = null,
  total = items.length,
): EventPage {
  return { items, next, related: relatedTo(...items), total };
}

export function eventWithRelated(event: Event): EventWithRelated {
  return { ...event, related: relatedTo(event) };
}
