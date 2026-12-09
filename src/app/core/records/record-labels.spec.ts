import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { provideI18nTesting } from '../../../testing/i18n';
import { FRANCOIS, LUCIA, noRelated } from '../../../testing/people';
import { LocaleService } from '../i18n/locale.service';
import { RecordLabels } from './record-labels';
import { EventSummary, PersonSummary, Related } from './records';

const summary = (person: typeof LUCIA): PersonSummary => ({
  id: person.id,
  names: person.names,
  sex: person.sex,
  deleted: false,
});

const BIRTH: EventSummary = {
  id: 'e-birth',
  type: 'birth',
  date: { modifier: 'about', start: { year: 1890, month: 5 } },
  participants: [{ person: LUCIA.id, role: 'principal' }],
  deleted: false,
};

const RELATED: Related = {
  ...noRelated(),
  people: { [LUCIA.id]: summary(LUCIA), [FRANCOIS.id]: summary(FRANCOIS) },
  families: {
    'f-couple': {
      id: 'f-couple',
      partners: [FRANCOIS.id, LUCIA.id],
      relationshipType: 'married',
      deleted: false,
    },
    'f-alone': { id: 'f-alone', partners: [LUCIA.id], relationshipType: 'unknown', deleted: false },
    'f-none': { id: 'f-none', partners: [], relationshipType: 'unknown', deleted: false },
  },
  events: {
    [BIRTH.id]: BIRTH,
    'e-custom': {
      id: 'e-custom',
      type: 'custom',
      customType: 'First communion',
      participants: [{ person: LUCIA.id, role: 'godparent' }],
      deleted: false,
    },
  },
};

describe('RecordLabels', () => {
  let labels: RecordLabels;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideI18nTesting()] });
    labels = TestBed.inject(RecordLabels);
  });

  const link = (entityType: string, entityId: string, field: string) =>
    labels.link({ entityType, entityId, field }, LUCIA.id, RELATED);

  it('names events by type and date, and custom ones by their own name', () => {
    expect(labels.event(BIRTH)).toBe('Birth, about May 1890');
    expect(labels.event(RELATED.events['e-custom'])).toBe('First communion');
  });

  it('names families by their partners', () => {
    expect(labels.family(RELATED.families['f-couple'], RELATED)).toBe(
      'François Dubois & Lucía Hernández García',
    );
    expect(labels.family(RELATED.families['f-none'], RELATED)).toBe('Family without partners');
  });

  it('says what each link of a person means', () => {
    expect(link('family', 'f-couple', 'partners')).toBe(
      'Partner in the family with François Dubois',
    );
    expect(link('family', 'f-alone', 'partners')).toBe('Partner in a family');
    expect(link('family', 'f-couple', 'children')).toBe(
      'Child in the family of François Dubois & Lucía Hernández García',
    );
    expect(link('family', 'f-none', 'children')).toBe('Child in a family without parents');
    expect(link('event', BIRTH.id, 'participants')).toBe('Birth, about May 1890 (main person)');
    expect(link('event', 'e-custom', 'participants')).toBe('First communion (godparent)');
  });

  it('names a record the user may not view by its type', () => {
    expect(link('event', 'e-hidden', 'participants')).toBe('An event you can’t view');
  });

  it('follows the language', () => {
    TestBed.inject(LocaleService);
    TestBed.inject(TranslocoService).setActiveLang('bg');

    expect(link('event', BIRTH.id, 'participants')).toBe(
      'Раждане, около май 1890 г. (главно лице)',
    );
  });
});
