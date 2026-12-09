import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { provideI18nTesting } from '../../../testing/i18n';
import { ME } from '../../../testing/me';
import { FRANCOIS, LUCIA, noRelated } from '../../../testing/people';
import { ELLIS_ISLAND, LOYASSE, LYON, placeWithRelated, placesPage } from '../../../testing/places';
import { provideCurrentUser } from '../../../testing/users';
import { API_BASE_URL, Me } from '../../core/api/api';
import { RecordDeletion } from '../../core/records/delete-record';
import { EventPage, Place } from '../../core/records/records';
import { PlacePage } from './place.page';

const API = 'http://api.test/api/v1';

/** A user with these accesses to places, who may view events too. */
const withPlaces = (...access: string[]): Me => ({
  ...ME,
  permissions: [
    { feature: 'places', access },
    { feature: 'events', access: ['view'] },
  ],
});

/** Events at Lyon, as `GET /events?place=` answers them: in date order, undated last. */
const LYON_EVENTS: EventPage = {
  items: [
    {
      id: 'e-marriage',
      type: 'marriage',
      date: { modifier: 'exact', start: { year: 1912, month: 6, day: 12 } },
      participants: [
        { person: FRANCOIS.id, role: 'principal' },
        { person: LUCIA.id, role: 'principal' },
      ],
      place: LYON.id,
      version: 1,
    },
    {
      id: 'e-residence',
      type: 'residence',
      participants: [{ person: 'p-hidden', role: 'principal' }],
      place: LYON.id,
      version: 1,
    },
  ],
  next: null,
  total: 2,
  related: {
    ...noRelated(),
    people: {
      [FRANCOIS.id]: { id: FRANCOIS.id, names: FRANCOIS.names, sex: 'male', deleted: false },
      [LUCIA.id]: { id: LUCIA.id, names: LUCIA.names, sex: 'female', deleted: false },
    },
  },
};

describe('PlacePage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<PlacePage>;
  const remove = vi.fn();

  function create(me: Me, place: Place, state?: unknown): void {
    remove.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ id: place.id })) },
        },
        { provide: RecordDeletion, useValue: { delete: remove } },
        provideCurrentUser(me),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    if (state) {
      TestBed.inject(Location).replaceState(`/places/${place.id}`, '', state);
    }
    fixture = TestBed.createComponent(PlacePage);
    TestBed.tick();
  }

  /** Opens the page and answers its requests: the place, the places inside, the events at it. */
  async function open(
    me: Me,
    place: Place,
    answers: { inside?: Place[]; events?: EventPage; state?: unknown } = {},
  ): Promise<HTMLElement> {
    create(me, place, answers.state);
    http.expectOne(`${API}/places/${place.id}`).flush(placeWithRelated(place));
    http
      .expectOne(`${API}/places?enclosedBy=${place.id}&limit=50`)
      .flush(placesPage(answers.inside ?? []));
    if (answers.events) {
      http.expectOne(`${API}/events?place=${place.id}&sort=date&limit=50`).flush(answers.events);
    }
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => http.verify());

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();
  const section = (page: HTMLElement, title: string) =>
    [...page.querySelectorAll<HTMLElement>('section')].find(
      (s) => text(s.querySelector('h2')) === title,
    );
  const actions = (page: HTMLElement) =>
    [...page.querySelectorAll('.actions a, .actions button')].map((a) => text(a));
  const noEvents = { ...LYON_EVENTS, items: [], total: 0 };

  it('shows a blurred placeholder while the place loads', () => {
    create(withPlaces('view'), LYON);
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('h1')?.getAttribute('aria-busy')).toBe('true');
    expect(element.querySelector('.content')?.hasAttribute('inert')).toBe(true);
    http.expectOne(`${API}/places/${LYON.id}`).flush(placeWithRelated(LYON));
    http.expectOne(`${API}/places?enclosedBy=${LYON.id}&limit=50`).flush(placesPage([]));
    http.expectOne(`${API}/events?place=${LYON.id}&sort=date&limit=50`).flush(noEvents);
  });

  it('shows the type, the places it lies in as links, the nearest first, and the coordinates', async () => {
    const page = await open(withPlaces('view'), LYON, { events: noEvents });

    expect(text(page.querySelector('h1'))).toBe('Lyon');
    expect(text(page.querySelector('.subtitle'))).toBe('City');
    const details = section(page, 'Details')!;
    expect(text(details.querySelector('.detail dd'))).toBe(
      'region Auvergne-Rhône-Alpes, country France',
    );
    expect(
      [...details.querySelectorAll<HTMLAnchorElement>('dd a')].map((a) => a.getAttribute('href')),
    ).toEqual(['/places/pl-aura', '/places/pl-france']);
    expect(text(details.querySelector('.numbers'))).toBe('45.764° N, 4.8357° E');
  });

  it('changes its language with the user’s', async () => {
    const page = await open(withPlaces('view'), LYON, { events: LYON_EVENTS });

    TestBed.inject(TranslocoService).setActiveLang('bg');
    await fixture.whenStable();

    expect(text(page.querySelector('.subtitle'))).toBe('Град');
    expect(text(section(page, 'Подробности')!.querySelector('.numbers'))).toBe(
      '45,764° с. ш., 4,8357° и. д.',
    );
    expect(text(page.querySelector('.event .when'))).toBe('12 юни 1912 г.');
  });

  it('has no details for a place that lies nowhere and has no coordinates', async () => {
    const page = await open(withPlaces('view'), ELLIS_ISLAND, { events: noEvents });

    expect(section(page, 'Details')).toBeUndefined();
    expect(text(section(page, 'Places inside')!.querySelector('.muted'))).toBe(
      'No places inside Ellis Island.',
    );
    expect(text(section(page, 'Events at Ellis Island')!.querySelector('.muted'))).toBe(
      'No events at Ellis Island.',
    );
  });

  it('lists the places inside it, with "New place inside" for creators', async () => {
    const page = await open(withPlaces('view', 'create'), LYON, {
      inside: [LOYASSE],
      events: noEvents,
    });

    const inside = section(page, 'Places inside')!;
    expect(
      [...inside.querySelectorAll('.row')].map(
        (row) => `${text(row.querySelector('.name'))} | ${text(row.querySelector('.hint'))}`,
      ),
    ).toEqual(['Cimetière de Loyasse | Cemetery']);
    expect(inside.querySelector('a.name')?.getAttribute('href')).toBe('/places/pl-loyasse');
    expect(inside.querySelector<HTMLAnchorElement>('.section-head a')?.getAttribute('href')).toBe(
      '/places/new?in=pl-lyon',
    );
    // Events at the places inside are on those places' pages.
    expect(text(section(page, 'Events at Lyon')!.querySelector('.hint'))).toBe(
      'Events at the places inside it are on their own pages.',
    );
  });

  it('lists the events at the place in date order, with who took part', async () => {
    const page = await open(withPlaces('view'), LYON, { events: LYON_EVENTS });

    const events = section(page, 'Events at Lyon')!;
    expect(
      [...events.querySelectorAll('.event')].map((event) =>
        [
          text(event.querySelector('.when')),
          text(event.querySelector('.type')),
          text(event.querySelector('.people')),
        ].join(' | '),
      ),
    ).toEqual([
      'June 12, 1912 | Marriage | François Dubois & Lucía Hernández García',
      'Date not known | Residence | Someone you can’t view',
    ]);
    expect(
      [...events.querySelectorAll<HTMLAnchorElement>('.people a')].map((a) =>
        a.getAttribute('href'),
      ),
    ).toEqual(['/people/p-francois', '/people/p-lucia']);
  });

  it('leaves the events out for a user who may not view them', async () => {
    const page = await open(
      { ...ME, permissions: [{ feature: 'places', access: ['view'] }] },
      LYON,
    );

    expect(section(page, 'Events at Lyon')).toBeUndefined();
    http.expectNone((request) => request.url.endsWith('/events'));
  });

  it('offers Edit and Delete only with those accesses, and links back to the list', async () => {
    expect(actions(await open(withPlaces('view'), LYON, { events: noEvents }))).toEqual([]);
    TestBed.resetTestingModule();
    const page = await open(withPlaces('view', 'edit', 'delete'), LYON, {
      events: noEvents,
      state: { placesList: { q: 'ly' } },
    });
    expect(actions(page)).toEqual(['Edit', 'Delete']);
    expect(page.querySelector('.actions a')?.getAttribute('href')).toBe('/places/pl-lyon/edit');
    expect(page.querySelector('a.back')?.getAttribute('href')).toBe('/places?q=ly');
  });

  it('deletes through the delete flow and goes back to the list, saying which place', async () => {
    const page = await open(withPlaces('view', 'delete'), LYON, {
      events: noEvents,
      state: { placesList: { q: 'ly' } },
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    remove.mockResolvedValue({ unlinked: 3 });

    page.querySelector<HTMLButtonElement>('.actions button')!.click();
    await fixture.whenStable();

    expect(remove).toHaveBeenCalledWith({
      type: 'place',
      id: LYON.id,
      url: `${API}/places/${LYON.id}`,
      version: LYON.version,
      label: 'Lyon',
    });
    expect(navigate).toHaveBeenCalledWith(['/places'], {
      queryParams: { q: 'ly' },
      state: { deletedPlace: { name: 'Lyon', type: 'city', unlinked: 3 } },
      replaceUrl: true,
    });
  });
});
