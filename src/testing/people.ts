import { Person, PersonPage, PersonWithRelated, Related } from '../app/core/records/records';

function person(id: string, names: Person['names'], sex: Person['sex'] = 'unknown'): Person {
  return { id, names, sex, notes: null, version: 1 };
}

export const LUCIA = person(
  'p-lucia',
  [
    { type: 'birth', given: 'Lucía', surname: 'Hernández García', nickname: 'Lucha' },
    { type: 'married', given: 'Lucía', surname: 'Dubois' },
  ],
  'female',
);
export const FRANCOIS = person(
  'p-francois',
  [{ type: 'birth', given: 'François', surname: 'Dubois' }],
  'male',
);
export const IVAN = person(
  'p-ivan',
  [
    { type: 'birth', given: 'Иван', surname: 'Петров' },
    { type: 'also-known-as', given: 'Ivan', surname: 'Petrov' },
  ],
  'male',
);
export const JOHN = person(
  'p-john',
  [{ type: 'birth', given: 'John', surname: 'Smith', suffix: 'Jr.' }],
  'male',
);
export const PIETER = person('p-pieter', [
  { type: 'birth', given: 'Pieter', surname: 'van der Berg' },
]);
/** Someone in an old photo, not identified yet. */
export const UNNAMED = person('p-unnamed', []);

/** As the server lists them by default: given name, people without a name first, Cyrillic last. */
export const PEOPLE: Person[] = [UNNAMED, FRANCOIS, JOHN, LUCIA, PIETER, IVAN];

/** An answer's `related` with nothing in it. */
export function noRelated(): Related {
  return { people: {}, families: {}, events: {}, places: {} };
}

export function peoplePage(items: Person[], next: string | null = null): PersonPage {
  return { items, next, related: noRelated() };
}

/** A person as `GET /people/{id}` answers. */
export function withRelated(person: Person, related: Related = noRelated()): PersonWithRelated {
  return { ...person, related };
}
