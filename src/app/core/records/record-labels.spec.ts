import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { provideI18nTesting } from '../../../testing/i18n';
import { FRANCOIS, LUCIA, noRelated } from '../../../testing/people';
import { ELLIS_ISLAND, GUADALAJARA, LOYASSE, LYON, relatedPlaces } from '../../../testing/places';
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

  it('tells places apart by their type and the places they lie in', () => {
    const related = relatedPlaces(LOYASSE);

    expect(labels.placeChain(LOYASSE, related)).toBe(
      'city Lyon, region Auvergne-Rhône-Alpes, country France',
    );
    expect(labels.placeDetail(LOYASSE, related)).toBe(
      'Cemetery · city Lyon, region Auvergne-Rhône-Alpes, country France',
    );
    expect(labels.placeChain(ELLIS_ISLAND, related)).toBeNull();
    expect(labels.placeDetail(ELLIS_ISLAND, related)).toBe('Other place');
  });

  it('names the kind of an other place as typed, and only of other places', () => {
    expect(labels.placeType({ type: 'other', customType: 'immigration station' })).toBe(
      'Immigration station',
    );
    expect(labels.placeType({ type: 'other', customType: ' ' })).toBe('Other place');
    expect(labels.placeType({ type: 'city', customType: 'околия' })).toBe('City');
    expect(labels.placeType({ type: 'municipality' })).toBe('Municipality');
  });

  it('names each place of a chain with its type, so places of one name tell apart', () => {
    const bulgaria = { id: 'bg', name: 'България', type: 'country' as const, enclosedBy: null };
    const oblast = { id: 'ob', name: 'Габрово', type: 'county' as const, enclosedBy: 'bg' };
    const obshtina = { id: 'mu', name: 'Габрово', type: 'municipality' as const, enclosedBy: 'ob' };
    const related = {
      ...noRelated(),
      places: Object.fromEntries(
        [bulgaria, oblast, obshtina].map((place) => [
          place.id,
          { ...place, customType: null, deleted: false },
        ]),
      ),
    };

    expect(labels.placeChain({ enclosedBy: 'mu' }, related)).toBe(
      'municipality Габрово, county Габрово, country България',
    );
    TestBed.inject(TranslocoService).setActiveLang('bg');
    expect(labels.placeChain({ enclosedBy: 'mu' }, related)).toBe(
      'община Габрово, област Габрово, държава България',
    );
    expect(labels.placeWithType({ name: 'Габрово', type: 'other', customType: 'околия' })).toBe(
      'околия Габрово',
    );
    expect(labels.placeWithType({ name: 'Ellis Island', type: 'other' })).toBe('Ellis Island');
  });

  it('writes coordinates with the hemispheres, as the language writes numbers', () => {
    expect(labels.coordinates(LYON.coordinates!)).toBe('45.764° N, 4.8357° E');
    expect(labels.coordinates(GUADALAJARA.coordinates!)).toBe('20.6767° N, 103.3475° W');
    expect(labels.coordinates({ latitude: -33.8688, longitude: 151.2093 })).toBe(
      '33.8688° S, 151.2093° E',
    );

    TestBed.inject(LocaleService);
    TestBed.inject(TranslocoService).setActiveLang('bg');
    expect(labels.coordinates(GUADALAJARA.coordinates!)).toBe('20,6767° с. ш., 103,3475° з. д.');
  });

  it('says that a place lies in the one deleted, and links the records that have pages', () => {
    const related: Related = { ...RELATED, places: relatedPlaces(LOYASSE).places };
    related.places[LOYASSE.id] = {
      id: LOYASSE.id,
      name: LOYASSE.name,
      type: 'cemetery',
      enclosedBy: LYON.id,
      deleted: false,
    };
    const placeLink = { entityType: 'place', entityId: LOYASSE.id, field: 'enclosedBy' };

    expect(labels.link(placeLink, LYON.id, related)).toBe('Cimetière de Loyasse (lies in it)');
    expect(labels.linkPage(placeLink, related)).toBe('/places/pl-loyasse');
    expect(
      labels.linkPage({ entityType: 'PERSON', entityId: FRANCOIS.id, field: 'x' }, related),
    ).toBe('/people/p-francois');
    expect(
      labels.linkPage({ entityType: 'event', entityId: BIRTH.id, field: 'place' }, related),
    ).toBe(`/events/${BIRTH.id}`);
    // Families have no pages yet, and a hidden record never gets a link.
    expect(
      labels.linkPage({ entityType: 'family', entityId: 'f-any', field: 'partners' }, related),
    ).toBeNull();
    expect(
      labels.linkPage({ entityType: 'place', entityId: 'pl-hidden', field: 'enclosedBy' }, related),
    ).toBeNull();
  });
});
