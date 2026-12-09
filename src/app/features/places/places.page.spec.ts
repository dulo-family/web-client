import { HttpRequest, provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoService } from '@jsverse/transloco';
import { settle } from '../../../testing/http';
import { provideI18nTesting } from '../../../testing/i18n';
import { ME } from '../../../testing/me';
import {
  ELLIS_ISLAND,
  FRANCE,
  GUADALAJARA,
  LOYASSE,
  LYON,
  PERUSHTITSA,
  placesPage,
} from '../../../testing/places';
import { provideCurrentUser } from '../../../testing/users';
import { API_BASE_URL, Me } from '../../core/api/api';
import { SEARCH_DELAY } from '../../core/api/list-address';
import { PlacesPage } from './places.page';

const PLACES_URL = 'http://api.test/api/v1/places';

/** A user with these accesses to places. */
const withPlaces = (...access: string[]): Me => ({
  ...ME,
  permissions: [{ feature: 'places', access }],
});

describe('PlacesPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  async function create(url = '/places', me = withPlaces('view'), state?: unknown): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([
          { path: 'places', component: PlacesPage },
          { path: 'places/:id', children: [] },
        ]),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        { provide: SEARCH_DELAY, useValue: 0 },
        provideCurrentUser(me),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    if (state) {
      await router.navigateByUrl(url, { state });
    } else {
      await harness.navigateByUrl(url);
    }
  }

  afterEach(() => http.verify());

  /** Matches `GET /places` with exactly these query parameters. */
  const places =
    (params: Record<string, string>) =>
    (request: HttpRequest<unknown>): boolean =>
      request.method === 'GET' &&
      request.url === PLACES_URL &&
      request.params.keys().length === Object.keys(params).length &&
      Object.entries(params).every(([key, value]) => request.params.get(key) === value);

  const expectRequest = (match: (request: HttpRequest<unknown>) => boolean): Promise<TestRequest> =>
    vi.waitFor(() => http.expectOne(match));

  async function page(): Promise<HTMLElement> {
    await settle();
    await harness.fixture.whenStable();
    return harness.routeNativeElement!;
  }

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();
  const rows = (page: HTMLElement) =>
    [...page.querySelectorAll('.rows .row')].map((row) =>
      [text(row.querySelector('.name')), ...[...row.querySelectorAll('.facts li')].map(text)].join(
        ' | ',
      ),
    );
  const button = (page: HTMLElement, label: string) =>
    [...page.querySelectorAll<HTMLButtonElement>('button')].find((b) => text(b) === label);
  const count = (page: HTMLElement) => text(page.querySelector('.count'));

  it('shows a blurred placeholder while the places load', async () => {
    await create();
    TestBed.tick();
    const element = harness.routeNativeElement!;

    expect(element.querySelector('.results')!.getAttribute('aria-busy')).toBe('true');
    expect(element.textContent).toContain('A place');
    http.expectOne(places({ limit: '50' })).flush(placesPage([]));
  });

  it('lists the places with their type and the places they lie in, and how many there are', async () => {
    await create();
    http
      .expectOne(places({ limit: '50' }))
      .flush(placesPage([LOYASSE, ELLIS_ISLAND, FRANCE, GUADALAJARA, LYON, PERUSHTITSA]));
    const element = await page();

    expect(text(element.querySelector('h1'))).toBe('Places');
    expect(rows(element)).toEqual([
      'Cimetière de Loyasse | Cemetery | in city Lyon, region Auvergne-Rhône-Alpes, country France',
      'Ellis Island | Other place',
      'France | Country',
      'Guadalajara | City | in region Jalisco, country México',
      'Lyon | City | in region Auvergne-Rhône-Alpes, country France',
      'Перущица | Town',
    ]);
    expect(count(element)).toBe('6 places');
    expect(element.querySelector('.count')!.getAttribute('role')).toBe('status');
    expect(button(element, 'Show more')).toBeUndefined();
    // Only creators get "New place".
    expect(element.querySelector('a[href="/places/new"]')).toBeNull();
  });

  it('asks the server for what the address holds, and clears it', async () => {
    await create('/places?q=ly&order=desc');
    http.expectOne(places({ limit: '50', q: 'ly', order: 'desc' })).flush(placesPage([LYON]));
    let element = await page();

    expect(count(element)).toBe('1 place matches');
    expect(element.querySelector<HTMLInputElement>('input[type="search"]')!.value).toBe('ly');
    expect(element.querySelector<HTMLSelectElement>('select')!.value).toBe('desc');
    expect([...element.querySelectorAll('.is-active label')].map(text)).toEqual(['Name', 'Order']);

    button(element, 'Clear filters')!.click();
    (await expectRequest(places({ limit: '50' }))).flush(placesPage([LYON, FRANCE]));
    element = await page();
    expect(router.url).toBe('/places');
    expect(count(element)).toBe('2 places');
  });

  it('searches as the user types, and orders Z to A', async () => {
    await create();
    http.expectOne(places({ limit: '50' })).flush(placesPage([FRANCE, LYON]));
    let element = await page();

    const search = element.querySelector<HTMLInputElement>('input[type="search"]')!;
    search.value = 'fra';
    search.dispatchEvent(new Event('input'));
    (await expectRequest(places({ limit: '50', q: 'fra' }))).flush(placesPage([FRANCE]));
    element = await page();
    expect(router.url).toBe('/places?q=fra');

    const order = element.querySelector<HTMLSelectElement>('select')!;
    order.value = 'desc';
    order.dispatchEvent(new Event('change'));
    (await expectRequest(places({ limit: '50', q: 'fra', order: 'desc' }))).flush(
      placesPage([FRANCE]),
    );
    await page();
    expect(router.url).toBe('/places?q=fra&order=desc');
  });

  it('adds the next page with Show more, saying how many of all are shown', async () => {
    await create();
    http.expectOne(places({ limit: '50' })).flush(placesPage([FRANCE, LYON], 'c1', 3));
    let element = await page();
    expect(count(element)).toBe('3 places');
    expect(text(element.querySelector('.more .shown'))).toBe('2 of 3 shown');

    button(element, 'Show more')!.click();
    http.expectOne(places({ limit: '50', after: 'c1' })).flush(placesPage([LOYASSE], null, 3));
    element = await page();

    expect(rows(element).map((row) => row.split(' | ')[0])).toEqual([
      'France',
      'Lyon',
      'Cimetière de Loyasse',
    ]);
    expect(button(element, 'Show more')).toBeUndefined();
  });

  it('says when no places match, and when there are none yet, offering "New place"', async () => {
    await create('/places?q=zz', withPlaces('view', 'create'));
    http.expectOne(places({ limit: '50', q: 'zz' })).flush(placesPage([]));
    let element = await page();
    expect(text(element.querySelector('.empty p'))).toBe('No places match these filters.');
    expect(count(element)).toBe('No places match');

    button(element, 'Clear filters')!.click();
    (await expectRequest(places({ limit: '50' }))).flush(placesPage([]));
    element = await page();
    expect(text(element.querySelector('.empty p'))).toBe('No places in the family tree yet.');
    expect(element.querySelectorAll('a[href="/places/new"]')).toHaveLength(2);
  });

  it('links each name to the place’s page, carrying the list’s query', async () => {
    await create('/places?q=ly');
    http.expectOne(places({ limit: '50', q: 'ly' })).flush(placesPage([LYON]));
    const element = await page();

    element.querySelector<HTMLAnchorElement>('a.name')!.click();
    await page();
    expect(router.url).toBe('/places/pl-lyon');
    expect(router.lastSuccessfulNavigation()?.extras.state).toEqual({ placesList: { q: 'ly' } });
  });

  it('says which place was just deleted', async () => {
    await create('/places', withPlaces('view'), {
      deletedPlace: { name: 'Lyon', type: 'city', unlinked: 2 },
    });
    (await expectRequest(places({ limit: '50' }))).flush(placesPage([FRANCE]));
    const element = await page();

    expect(text(element.querySelector('.deleted'))).toBe(
      'City Lyon was deleted and taken out of 2 records.',
    );
  });

  it('says it in Bulgarian, the word agreeing with the type', async () => {
    await create('/places', withPlaces('view'), {
      deletedPlace: { name: 'France', type: 'country', unlinked: 1 },
    });
    TestBed.inject(TranslocoService).setActiveLang('bg');
    (await expectRequest(places({ limit: '50' }))).flush(placesPage([LYON]));
    const element = await page();

    expect(text(element.querySelector('.deleted'))).toBe(
      'Държава France беше изтрита и премахната от 1 запис.',
    );
  });

  it('says of a place with its own kind that “the place” was deleted, in Bulgarian', async () => {
    await create('/places', withPlaces('view'), {
      deletedPlace: { name: 'Габрово', type: 'other', customType: 'околия', unlinked: 0 },
    });
    TestBed.inject(TranslocoService).setActiveLang('bg');
    (await expectRequest(places({ limit: '50' }))).flush(placesPage([LYON]));
    const element = await page();

    expect(text(element.querySelector('.deleted'))).toBe('Мястото Габрово (Околия) беше изтрито.');
  });

  it('speaks Bulgarian', async () => {
    await create();
    TestBed.inject(TranslocoService).setActiveLang('bg');
    http.expectOne(places({ limit: '50' })).flush(placesPage([LYON, PERUSHTITSA]));
    const element = await page();

    expect(rows(element)).toEqual([
      'Lyon | Град | в регион Auvergne-Rhône-Alpes, държава France',
      'Перущица | Градче',
    ]);
    expect(count(element)).toBe('2 места');
  });
});
