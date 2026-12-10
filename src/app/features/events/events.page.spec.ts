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
import { BIRTH, CENSUS, MARRIAGE, eventsPage } from '../../../testing/events';
import { settle } from '../../../testing/http';
import { provideI18nTesting } from '../../../testing/i18n';
import { ME } from '../../../testing/me';
import { LUCIA, peoplePage, withRelated } from '../../../testing/people';
import { provideCurrentUser } from '../../../testing/users';
import { API_BASE_URL, Me } from '../../core/api/api';
import { SEARCH_DELAY } from '../../core/api/list-address';
import { EventsPage } from './events.page';

const API = 'http://api.test/api/v1';

/** A user with these accesses to events, who may view people and places too. */
const withEvents = (...access: string[]): Me => ({
  ...ME,
  permissions: [
    { feature: 'events', access },
    { feature: 'people', access: ['view'] },
    { feature: 'places', access: ['view'] },
  ],
});

describe('EventsPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  async function create(url = '/events', me = withEvents('view'), state?: unknown): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([
          { path: 'events', component: EventsPage },
          { path: 'events/:id', children: [] },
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

  afterEach(() => {
    http.verify();
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  /** Matches a `GET` of the path with exactly these query parameters. */
  const get =
    (path: string, params: Record<string, string>) =>
    (request: HttpRequest<unknown>): boolean =>
      request.method === 'GET' &&
      request.url === `${API}${path}` &&
      request.params.keys().length === Object.keys(params).length &&
      Object.entries(params).every(([key, value]) => request.params.get(key) === value);
  const events = (params: Record<string, string>) => get('/events', { limit: '50', ...params });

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
      [
        text(row.querySelector('.when')),
        text(row.querySelector('.name')),
        ...[...row.querySelectorAll('.facts li')].map(text),
      ].join(' | '),
    );
  const button = (page: HTMLElement, label: string) =>
    [...page.querySelectorAll<HTMLButtonElement>('button')].find((b) => text(b) === label);
  const count = (page: HTMLElement) => text(page.querySelector('.count'));

  it('shows a blurred placeholder while the events load', async () => {
    await create();
    TestBed.tick();
    const element = harness.routeNativeElement!;

    expect(element.querySelector('.results')!.getAttribute('aria-busy')).toBe('true');
    expect(element.textContent).toContain('An event');
    http.expectOne(events({})).flush(eventsPage([]));
  });

  it('lists the events with the date, the type, whom they are about and where', async () => {
    await create();
    http.expectOne(events({})).flush(eventsPage([BIRTH, MARRIAGE, CENSUS]));
    const element = await page();

    expect(text(element.querySelector('h1'))).toBe('Events');
    expect(rows(element)).toEqual([
      'about 1890 | Birth | Иван Петров | Перущица',
      'June 12, 1912 | Marriage | Lucía Hernández García & François Dubois | Lyon, Auvergne-Rhône-Alpes',
      'Date not known | Census',
    ]);
    expect(count(element)).toBe('3 events');
    expect(element.querySelector('a.name')?.getAttribute('href')).toBe('/events/e-birth');
    // Only creators get "New event".
    expect(element.querySelector('a[href="/events/new"]')).toBeNull();
  });

  it('shows the person filtered by, and the type and order the address holds', async () => {
    await create('/events?person=p-lucia&type=marriage&sort=created&order=desc');
    http
      .expectOne(events({ person: 'p-lucia', type: 'marriage', sort: 'created', order: 'desc' }))
      .flush(eventsPage([MARRIAGE]));
    http.expectOne(`${API}/people/p-lucia`).flush(withRelated(LUCIA));
    let element = await page();

    expect(count(element)).toBe('1 event matches');
    expect(element.querySelector<HTMLInputElement>('dulo-record-picker input')!.value).toBe(
      'Lucía Hernández García',
    );
    expect([...element.querySelectorAll('.is-active label')].map(text)).toEqual([
      'Person',
      'Type',
      'Sort by',
    ]);

    button(element, 'Clear filters')!.click();
    (await expectRequest(events({}))).flush(eventsPage([BIRTH]));
    element = await page();
    expect(router.url).toBe('/events');
    expect(count(element)).toBe('1 event');
  });

  it('filters by a person picked from the list', async () => {
    await create();
    http.expectOne(events({})).flush(eventsPage([BIRTH, MARRIAGE]));
    let element = await page();

    element.querySelector<HTMLInputElement>('dulo-record-picker input')!.click();
    (await expectRequest(get('/people', { limit: '10' }))).flush(peoplePage([LUCIA]));
    await page();
    const option = await vi.waitFor(() => {
      const found = document.querySelector<HTMLElement>('[role="option"]');
      expect(found).not.toBeNull();
      return found!;
    });
    expect(text(option)).toContain('Female');
    option.click();

    (await expectRequest(events({ person: 'p-lucia' }))).flush(eventsPage([MARRIAGE]));
    element = await page();
    expect(router.url).toBe('/events?person=p-lucia');
    expect(rows(element)).toHaveLength(1);
  });

  it('adds the next page with Show more', async () => {
    await create();
    http.expectOne(events({})).flush(eventsPage([BIRTH], 'c1', 2));
    let element = await page();
    expect(text(element.querySelector('.more .shown'))).toBe('1 of 2 shown');

    button(element, 'Show more')!.click();
    http.expectOne(events({ after: 'c1' })).flush(eventsPage([CENSUS], null, 2));
    element = await page();
    expect(rows(element).map((row) => row.split(' | ')[1])).toEqual(['Birth', 'Census']);
  });

  it('says when no events match, and when there are none yet, offering "New event"', async () => {
    await create('/events?type=burial', withEvents('view', 'create'));
    http.expectOne(events({ type: 'burial' })).flush(eventsPage([]));
    let element = await page();
    expect(text(element.querySelector('.empty p'))).toBe('No events match these filters.');

    button(element, 'Clear filters')!.click();
    (await expectRequest(events({}))).flush(eventsPage([]));
    element = await page();
    expect(text(element.querySelector('.empty p'))).toBe('No events in the family tree yet.');
    expect(element.querySelectorAll('a[href="/events/new"]')).toHaveLength(2);
  });

  it('says which event was just deleted, in Bulgarian too', async () => {
    await create('/events', withEvents('view'), {
      deletedEvent: { label: 'Сватба, 12 юни 1912 г.' },
    });
    TestBed.inject(TranslocoService).setActiveLang('bg');
    (await expectRequest(events({}))).flush(eventsPage([BIRTH]));
    const element = await page();

    expect(text(element.querySelector('.deleted'))).toBe(
      'Събитието „Сватба, 12 юни 1912 г.“ беше изтрито.',
    );
    expect(rows(element)).toEqual(['около 1890 г. | Раждане | Иван Петров | Перущица']);
    expect(count(element)).toBe('1 събитие');
  });
});
