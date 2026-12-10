import {
  Event,
  EventRequest,
  EventType,
  ParticipantRole,
  Related,
  takesFamily,
} from '../../core/records/records';
import { PickerOption } from '../../ui/record-picker/record-picker';
import {
  DateDraft,
  blankDate,
  dateDraftOf,
  dateProblems,
  dateValue,
  sameDate,
} from '../../ui/date-field/date-draft';

/** Someone in the form's people: the person picked (null until then) and their role. */
export interface DraftParticipant {
  /** Follows the card as it moves. */
  readonly key: number;
  readonly person: PickerOption | null;
  readonly role: ParticipantRole;
}

/** A family as the form holds it: the picker's option, with its partners. */
export interface DraftFamily extends PickerOption {
  readonly partners: readonly string[];
}

/** What the event form holds. */
export interface EventDraft {
  /** Null until chosen: a new event has no default type. */
  readonly type: EventType | null;
  readonly customType: string;
  readonly date: DateDraft;
  readonly place: PickerOption | null;
  readonly family: DraftFamily | null;
  readonly participants: readonly DraftParticipant[];
  readonly description: string;
}

/** What is wrong with the form, field by field, before it goes to the server. */
export interface EventFormProblems {
  readonly type: boolean;
  readonly customType: boolean;
  readonly date: boolean;
  /** The event has a family, but its type is about one person (a birth, a death). */
  readonly family: boolean;
  /** The keys of the cards without a person. */
  readonly people: readonly number[];
}

let nextKey = 0;

export function blankParticipant(): DraftParticipant {
  return { key: nextKey++, person: null, role: 'principal' };
}

/** A new event's form: no type, no date, nobody yet. */
export function blankEventDraft(): EventDraft {
  return {
    type: null,
    customType: '',
    date: blankDate(),
    place: null,
    family: null,
    participants: [],
    description: '',
  };
}

/**
 * The form of an event as saved; `name` names a linked record from `related` (a person the user
 * may not view by type only).
 */
export function eventDraftOf(
  event: Event,
  related: Related,
  name: {
    person(id: string): string;
    place(id: string): string;
    family(id: string): string;
  },
): EventDraft {
  return {
    type: event.type,
    customType: event.customType ?? '',
    date: dateDraftOf(event.date),
    place: event.place ? { id: event.place, label: name.place(event.place), detail: '' } : null,
    family: event.family
      ? {
          id: event.family,
          label: name.family(event.family),
          detail: '',
          partners: related.families[event.family]?.partners ?? [],
        }
      : null,
    participants: event.participants.map((p) => ({
      key: nextKey++,
      person: { id: p.person, label: name.person(p.person), detail: '' },
      role: p.role,
    })),
    description: event.description ?? '',
  };
}

/**
 * The people a family takes along: its partners leave the people of the form, since they take
 * part through it.
 */
export function withFamily(draft: EventDraft, family: DraftFamily | null): EventDraft {
  const partners = new Set(family?.partners ?? []);
  return {
    ...draft,
    family,
    participants: draft.participants.filter((p) => !p.person || !partners.has(p.person.id)),
  };
}

/** What is wrong; a date's own problems include the parts still missing. */
export function eventFormProblems(draft: EventDraft): EventFormProblems {
  return {
    type: draft.type === null,
    customType: draft.type === 'custom' && !draft.customType.trim(),
    date: dateProblems(draft.date).length > 0,
    family: draft.family !== null && draft.type !== null && !takesFamily(draft.type),
    people: draft.participants.filter((p) => !p.person).map((p) => p.key),
  };
}

export function eventFormValid(problems: EventFormProblems): boolean {
  return (
    !problems.type &&
    !problems.customType &&
    !problems.date &&
    !problems.family &&
    problems.people.length === 0
  );
}

/** What `POST /events` and `PUT /events/{id}` take; call it on a valid form. */
export function eventRequest(draft: EventDraft): EventRequest {
  const type = draft.type ?? 'custom';
  return {
    type,
    customType: type === 'custom' ? draft.customType.trim() : null,
    date: dateValue(draft.date),
    place: draft.place?.id ?? null,
    family: draft.family?.id ?? null,
    participants: draft.participants
      .filter((p) => p.person)
      .map((p) => ({ person: p.person?.id ?? '', role: p.role })),
    description: draft.description.trim() || null,
  };
}

/**
 * Whether the form offers a family: for the types a family can take part in, and while the event
 * has one anyway (saved before the type changed), so it can be cleared.
 */
export function familyOffered(draft: EventDraft): boolean {
  return (draft.type !== null && takesFamily(draft.type)) || draft.family !== null;
}

/** Whether two forms would save the same event. */
export function sameEventDraft(a: EventDraft, b: EventDraft): boolean {
  const rest = (draft: EventDraft) =>
    JSON.stringify({
      type: draft.type,
      customType: draft.type === 'custom' ? draft.customType.trim() : '',
      place: draft.place?.id ?? null,
      family: draft.family?.id ?? null,
      participants: draft.participants.map((p) => [p.person?.id ?? null, p.role]),
      description: draft.description.trim(),
    });
  return rest(a) === rest(b) && sameDate(a.date, b.date);
}
