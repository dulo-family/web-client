import { BIRTH, CENSUS, DUBOIS_FAMILY, MARRIAGE, relatedTo } from '../../../testing/events';
import { FRANCOIS, JOHN, LUCIA } from '../../../testing/people';
import { blankDate } from '../../ui/date-field/date-draft';
import {
  EventDraft,
  blankEventDraft,
  blankParticipant,
  eventDraftOf,
  eventFormProblems,
  eventFormValid,
  eventRequest,
  familyOffered,
  sameEventDraft,
  withFamily,
} from './event-form';

const names = {
  person: (id: string) => `person ${id}`,
  place: (id: string) => `place ${id}`,
  family: (id: string) => `family ${id}`,
};
const draftOf = (event = MARRIAGE) => eventDraftOf(event, relatedTo(event), names);
const option = (id: string) => ({ id, label: id, detail: '' });

describe('event form', () => {
  it('saves an event as it was read', () => {
    expect(eventRequest(draftOf(MARRIAGE))).toEqual({
      type: 'marriage',
      customType: null,
      date: {
        modifier: 'exact',
        start: { year: 1912, month: 6, day: 12 },
        end: null,
        text: '12 juin 1912',
      },
      place: MARRIAGE.place,
      family: DUBOIS_FAMILY.id,
      participants: [{ person: JOHN.id, role: 'witness' }],
      description: 'Civil and church wedding on the same day.',
    });
    expect(eventRequest(draftOf(BIRTH)).date).toEqual({
      modifier: 'about',
      start: { year: 1890, month: null, day: null },
      end: null,
      text: null,
    });
    expect(eventRequest(draftOf(CENSUS))).toMatchObject({
      type: 'custom',
      customType: 'Census',
      date: null,
      participants: [],
    });
  });

  it('keeps the family’s partners, who take part through it', () => {
    expect(draftOf().family).toEqual({
      id: DUBOIS_FAMILY.id,
      label: `family ${DUBOIS_FAMILY.id}`,
      detail: '',
      partners: [LUCIA.id, FRANCOIS.id],
    });
  });

  it('drops a family’s partners from the people when it is picked', () => {
    const draft: EventDraft = {
      ...blankEventDraft(),
      participants: [
        { ...blankParticipant(), person: option(LUCIA.id) },
        { ...blankParticipant(), person: option(JOHN.id), role: 'witness' },
        blankParticipant(),
      ],
    };
    const family = { ...option(DUBOIS_FAMILY.id), partners: DUBOIS_FAMILY.partners };
    const picked = withFamily(draft, family);
    expect(picked.family).toBe(family);
    expect(picked.participants.map((p) => p.person?.id ?? null)).toEqual([JOHN.id, null]);
    expect(withFamily(picked, null).family).toBeNull();
  });

  it('needs a type, what happened for “Something else”, and a person on every card', () => {
    const blank = blankEventDraft();
    expect(eventFormProblems(blank)).toEqual({
      type: true,
      customType: false,
      date: false,
      family: false,
      people: [],
    });
    const card = blankParticipant();
    const custom: EventDraft = { ...blank, type: 'custom', customType: ' ', participants: [card] };
    expect(eventFormProblems(custom)).toEqual({
      type: false,
      customType: true,
      date: false,
      family: false,
      people: [card.key],
    });
    expect(eventFormValid(eventFormProblems(custom))).toBe(false);
    expect(eventFormValid(eventFormProblems({ ...blank, type: 'birth' }))).toBe(true);
  });

  it('offers a family only on the types a family can take part in, or while it has one', () => {
    const family = { ...option(DUBOIS_FAMILY.id), partners: DUBOIS_FAMILY.partners };
    const blank = blankEventDraft();
    expect(familyOffered(blank)).toBe(false);
    for (const type of ['engagement', 'marriage', 'divorce', 'residence', 'custom'] as const) {
      expect(familyOffered({ ...blank, type })).toBe(true);
      expect(eventFormProblems({ ...blank, type, family }).family).toBe(false);
    }
    for (const type of ['birth', 'death', 'occupation'] as const) {
      expect(familyOffered({ ...blank, type })).toBe(false);
      // Saved with one anyway: offered, so it can be cleared, and wrong until it is.
      expect(familyOffered({ ...blank, type, family })).toBe(true);
      expect(eventFormProblems({ ...blank, type, family }).family).toBe(true);
    }
  });

  it('counts a date’s problems, missing parts included', () => {
    const draft: EventDraft = {
      ...blankEventDraft(),
      type: 'birth',
      date: { ...blankDate(), start: { year: '', month: '5', day: '' } },
    };
    expect(eventFormProblems(draft).date).toBe(true);
  });

  it('sends what is typed trimmed, and what is empty as null', () => {
    const draft: EventDraft = {
      ...blankEventDraft(),
      type: 'birth',
      customType: 'left over',
      description: '  ',
    };
    expect(eventRequest(draft)).toEqual({
      type: 'birth',
      customType: null,
      date: null,
      place: null,
      family: null,
      participants: [],
      description: null,
    });
  });

  it('tells a changed form from one as read', () => {
    expect(sameEventDraft(draftOf(), draftOf())).toBe(true);
    expect(sameEventDraft(draftOf(), { ...draftOf(), description: 'Another' })).toBe(false);
    const moved = draftOf(BIRTH);
    expect(
      sameEventDraft(moved, {
        ...moved,
        participants: [{ ...moved.participants[0], role: 'other' }],
      }),
    ).toBe(false);
  });
});
