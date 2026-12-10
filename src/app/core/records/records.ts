import { Schemas } from '../api/api';

/** The genealogy records of the server's API (people, families, events, places). */
export type Person = Schemas['Person'];
/** A person as `GET /people/{id}` and saves answer: with summaries of the records they link to. */
export type PersonWithRelated = Schemas['WithRelatedPerson'];
export type PersonRequest = Schemas['PersonRequest'];
export type PersonName = Schemas['PersonName'];
export type PersonPage = Schemas['PageWithRelatedPerson'];
export type Place = Schemas['Place'];
/** A place as `GET /places/{id}` and saves answer: with the places it lies in, up to the outermost. */
export type PlaceWithRelated = Schemas['WithRelatedPlace'];
export type PlaceRequest = Schemas['PlaceRequest'];
export type PlacePage = Schemas['PageWithRelatedPlace'];
export type Coordinates = Schemas['Coordinates'];
export type Event = Schemas['Event'];
/** An event as `GET /events/{id}` and saves answer: with summaries of the records it links to. */
export type EventWithRelated = Schemas['WithRelatedEvent'];
export type EventRequest = Schemas['EventRequest'];
export type EventPage = Schemas['PageWithRelatedEvent'];
export type Participant = Schemas['Participant'];
export type Family = Schemas['Family'];
export type FamilyPage = Schemas['PageWithRelatedFamily'];
/** Summaries of the records an answer names, by type and id. */
export type Related = Schemas['Related'];
export type PersonSummary = Schemas['PersonSummary'];
export type FamilySummary = Schemas['FamilySummary'];
export type EventSummary = Schemas['EventSummary'];
export type PlaceSummary = Schemas['PlaceSummary'];
export type GenealogicalDate = Schemas['GenealogicalDate'];
export type PartialDate = Schemas['PartialDate'];
export type Sex = Person['sex'];
export type NameType = PersonName['type'];
export type RelationshipType = Schemas['Family']['relationshipType'];
export type ChildRelation = Schemas['Child']['relation'];
export type ParticipantRole = Schemas['Participant']['role'];
export type PlaceType = Schemas['Place']['type'];
export type DateModifier = Schemas['GenealogicalDate']['modifier'];

/** The server's limits on records, as it checks them. */
export const PERSON_NAMES_MAX = 20;
export const NAME_PART_MAX_LENGTH = 100;
export const NOTES_MAX_LENGTH = 10_000;
export const FAMILY_PARTNERS_MAX = 2;
export const FAMILY_CHILDREN_MAX = 100;
export const EVENT_PARTICIPANTS_MAX = 100;
export const CUSTOM_EVENT_TYPE_MAX_LENGTH = 100;
export const DATE_TEXT_MAX_LENGTH = 100;
export const PLACE_NAME_MAX_LENGTH = 200;
/** What kind of place an "other place" is, such as "Околия" or "Farm". */
export const PLACE_CUSTOM_TYPE_MAX_LENGTH = 100;
export const LATITUDE_MAX = 90;
export const LONGITUDE_MAX = 180;
export const YEAR_MIN = 1;
export const YEAR_MAX = 9999;
/** The longest search (`q`) the record lists take. */
export const RECORD_SEARCH_MAX_LENGTH = 100;

/**
 * The sexes a person can be given. The server also knows `other` and `unknown`: a person whose
 * sex isn't chosen is saved as `unknown`, and `other` is shown when it comes but not offered.
 */
export const SEXES: readonly Sex[] = ['female', 'male'];
export const NAME_TYPES: readonly NameType[] = [
  'birth',
  'married',
  'also-known-as',
  'religious',
  'other',
];
export const RELATIONSHIP_TYPES: readonly RelationshipType[] = [
  'married',
  'civil-union',
  'partners',
  'unknown',
];
export const CHILD_RELATIONS: readonly ChildRelation[] = ['birth', 'adopted', 'foster', 'step'];
/** The server's event types (the API declares them as text); `custom` takes its own name. */
export const EVENT_TYPES = [
  'birth',
  'baptism',
  'engagement',
  'marriage',
  'divorce',
  'education',
  'occupation',
  'military',
  'residence',
  'emigration',
  'immigration',
  'death',
  'burial',
  'cremation',
  'custom',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];
/**
 * The types of event a family can take part in, its partners through it (user decision, as
 * GEDCOM's family events plus the homes and moves a family shares; dulo-server#95): the others are
 * about one person.
 */
export const FAMILY_EVENT_TYPES: readonly EventType[] = [
  'engagement',
  'marriage',
  'divorce',
  'residence',
  'emigration',
  'immigration',
  'custom',
];

/** Whether an event of the type can belong to a family. */
export function takesFamily(type: EventType): boolean {
  return FAMILY_EVENT_TYPES.includes(type);
}
export const PARTICIPANT_ROLES: readonly ParticipantRole[] = [
  'principal',
  'witness',
  'godparent',
  'officiant',
  'other',
];
export const PLACE_TYPES: readonly PlaceType[] = [
  'country',
  'region',
  'county',
  'municipality',
  'city',
  'town',
  'village',
  'parish',
  'address',
  'building',
  'cemetery',
  'other',
];
export const DATE_MODIFIERS: readonly DateModifier[] = [
  'exact',
  'about',
  'estimated',
  'before',
  'after',
  'between',
];

const joined = (...parts: (string | null | undefined)[]): string =>
  parts
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ');

/**
 * A name as it's read: prefix, given names, surname and suffix ("Dr. Jürgen Müller",
 * "John Smith Jr."). Empty when the name has none of them.
 */
export function nameLabel(name: PersonName): string {
  return joined(name.prefix, name.given, name.surname, name.suffix);
}

/**
 * A name surname first, for lists sorted by surname: "van der Berg, Pieter",
 * "Smith, John Jr.". Without a surname, as it's read.
 */
export function nameLabelSurnameFirst(name: PersonName): string {
  const surname = name.surname?.trim();
  const rest = joined(name.prefix, name.given, name.suffix);
  if (!surname) {
    return rest;
  }
  return rest ? `${surname}, ${rest}` : surname;
}

/**
 * How a person is named everywhere: their first name, the one shown. Null for a person without
 * names, whom pages show as "Unnamed person" (`records.unnamedPerson`).
 */
export function personLabel(
  person: Pick<Person, 'names'>,
  order: 'given' | 'surname' = 'given',
): string | null {
  const name = person.names[0];
  if (!name) {
    return null;
  }
  const label = order === 'surname' ? nameLabelSurnameFirst(name) : nameLabel(name);
  return label || null;
}
