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
import {
  FRANCOIS,
  IVAN,
  JOHN,
  LUCIA,
  PEOPLE,
  PIETER,
  UNNAMED,
  peoplePage,
} from '../../../testing/people';
import { API_BASE_URL } from '../../core/api/api';
import { SEARCH_DELAY } from '../../core/api/list-address';
import { ME, VIEWER } from '../../../testing/me';
import { provideCurrentUser } from '../../../testing/users';
import { Me } from '../../core/api/api';
import { PeoplePage } from './people.page';

/** A user who may also create people. */
const CREATOR: Me = { ...ME, permissions: [{ feature: 'people', access: ['view', 'create'] }] };

const PEOPLE_URL = 'http://api.test/api/v1/people';

describe('PeoplePage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  async function create(url = '/people', me: Me = VIEWER, state?: unknown): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([
          { path: 'people', component: PeoplePage },
          { path: 'people/:id', children: [] },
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

  /** Matches `GET /people` with exactly these query parameters. */
  const people =
    (params: Record<string, string>) =>
    (request: HttpRequest<unknown>): boolean =>
      request.method === 'GET' &&
      request.url === PEOPLE_URL &&
      request.params.keys().length === Object.keys(params).length &&
      Object.entries(params).every(([key, value]) => request.params.get(key) === value);

  /** Waits for the request, which may follow a navigation. */
  const expectRequest = (match: (request: HttpRequest<unknown>) => boolean): Promise<TestRequest> =>
    vi.waitFor(() => http.expectOne(match));

  async function page(): Promise<HTMLElement> {
    await settle();
    await harness.fixture.whenStable();
    return harness.routeNativeElement!;
  }

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();
  const names = (page: HTMLElement) =>
    [...page.querySelectorAll('.people .name')].map((name) => text(name));
  const facts = (page: HTMLElement, name: string) => {
    const row = [...page.querySelectorAll('li.person')].find(
      (li) => text(li.querySelector('.name')) === name,
    );
    return [...(row?.querySelectorAll('.facts li') ?? [])].map((li) => text(li));
  };
  const button = (page: HTMLElement, label: string) =>
    [...page.querySelectorAll<HTMLButtonElement>('button')].find((b) => text(b) === label);
  const sortSelect = (page: HTMLElement) => page.querySelector<HTMLSelectElement>('select')!;
  const search = (page: HTMLElement) =>
    page.querySelector<HTMLInputElement>('input[type="search"]')!;
  const status = (page: HTMLElement) => text(page.querySelector('[role="status"]'));
  const marked = (page: HTMLElement) =>
    [...page.querySelectorAll('.is-active label')].map((label) => text(label));
  const clearLink = (page: HTMLElement) =>
    page.querySelector<HTMLButtonElement>('.clear-line button');

  it('shows a blurred placeholder while the people load', async () => {
    await create();
    TestBed.tick();
    const element = harness.routeNativeElement!;

    const results = element.querySelector('.results')!;
    expect(results.getAttribute('aria-busy')).toBe('true');
    expect(results.hasAttribute('inert')).toBe(true);
    expect(element.textContent).toContain('A family member');
    http.expectOne(people({ limit: '50' })).flush(peoplePage(PEOPLE));
  });

  it('lists the people with their sex and other names', async () => {
    await create();
    http.expectOne(people({ limit: '50' })).flush(peoplePage(PEOPLE));
    const element = await page();

    expect(element.querySelector('h1')?.textContent).toContain('People');
    expect(names(element)).toEqual([
      'Unnamed person',
      'François Dubois',
      'John Smith Jr.',
      'Lucía Hernández García (Lucha)',
      'Pieter van der Berg',
      'Иван Петров',
    ]);
    expect(element.querySelector('.name.unnamed')).not.toBeNull();
    // Only the sex: the other names are on the person's page.
    expect(facts(element, 'Lucía Hernández García (Lucha)')).toEqual(['Female']);
    expect(facts(element, 'Иван Петров')).toEqual(['Male']);
    // An unknown sex says nothing.
    expect(facts(element, 'Pieter van der Berg')).toEqual([]);
    expect(status(element)).toBe('6 people');
    expect(button(element, 'Show more')).toBeUndefined();
  });

  it('asks the server for what the address holds, and reads names surname first', async () => {
    await create('/people?q=dubois&sort=surname&order=desc');
    http
      .expectOne(people({ limit: '50', q: 'dubois', sort: 'surname', order: 'desc' }))
      .flush(peoplePage([LUCIA, FRANCOIS]));
    const element = await page();

    // Sorted by the shown name's surname: Lucía's is Hernández García.
    expect(names(element)).toEqual(['Hernández García, Lucía (Lucha)', 'Dubois, François']);
    // A search makes it a count of those that match.
    expect(status(element)).toBe('2 people match');
    expect(search(element).value).toBe('dubois');
    expect(sortSelect(element).value).toBe('surname:desc');
    expect([...sortSelect(element).options].map((option) => text(option))).toEqual([
      'Given name, A to Z',
      'Given name, Z to A',
      'Surname, A to Z',
      'Surname, Z to A',
    ]);
    expect(marked(element)).toEqual(['Name', 'Sort by']);
    expect(text(clearLink(element))).toBe('Clear filters');
  });

  it('puts the search and the order into the address, which asks again', async () => {
    await create();
    http.expectOne(people({ limit: '50' })).flush(peoplePage(PEOPLE));
    let element = await page();
    expect(marked(element)).toEqual([]);
    expect(clearLink(element)).toBeNull();

    const field = search(element);
    field.value = ' van der ';
    field.dispatchEvent(new Event('input'));
    (await expectRequest(people({ limit: '50', q: 'van der' }))).flush(peoplePage([PIETER]));
    expect(router.url).toBe('/people?q=van%20der');

    const select = sortSelect(element);
    select.value = 'surname:asc';
    select.dispatchEvent(new Event('change'));
    (await expectRequest(people({ limit: '50', q: 'van der', sort: 'surname' }))).flush(
      peoplePage([PIETER]),
    );
    element = await page();
    expect(router.url).toBe('/people?q=van%20der&sort=surname');
    expect(names(element)).toEqual(['van der Berg, Pieter']);
    expect(search(element).value).toBe(' van der ');

    clearLink(element)!.click();
    (await expectRequest(people({ limit: '50' }))).flush(peoplePage(PEOPLE));
    element = await page();
    expect(router.url).toBe('/people');
    expect(search(element).value).toBe('');
    expect(clearLink(element)).toBeNull();
  });

  it('adds the next page with Show more', async () => {
    await create();
    http.expectOne(people({ limit: '50' })).flush(peoplePage([UNNAMED, FRANCOIS], 'c1', 4));
    let element = await page();
    // How many there are in all, and how many of them are shown.
    expect(status(element)).toBe('4 people');
    expect(text(element.querySelector('.more .shown'))).toBe('2 of 4 shown');

    button(element, 'Show more')!.click();
    http.expectOne(people({ limit: '50', after: 'c1' })).flush(peoplePage([JOHN, IVAN], null, 4));
    element = await page();

    expect(names(element)).toEqual([
      'Unnamed person',
      'François Dubois',
      'John Smith Jr.',
      'Иван Петров',
    ]);
    expect(button(element, 'Show more')).toBeUndefined();
  });

  it('says when nobody matches the search, and clears it from there', async () => {
    await create('/people?q=zz');
    http.expectOne(people({ limit: '50', q: 'zz' })).flush(peoplePage([]));
    const element = await page();

    expect(text(element.querySelector('.empty p'))).toBe('No one matches these filters.');
    expect(status(element)).toBe('No people match');
    button(element, 'Clear filters')!.click();
    (await expectRequest(people({ limit: '50' }))).flush(peoplePage(PEOPLE));
    expect(router.url).toBe('/people');
  });

  it('says when the family tree has nobody yet', async () => {
    await create();
    http.expectOne(people({ limit: '50' })).flush(peoplePage([]));
    const element = await page();

    expect(text(element.querySelector('.empty'))).toBe('No people in the family tree yet.');
  });

  it('shows why the people couldn’t be read, and tries again', async () => {
    await create();
    http
      .expectOne(people({ limit: '50' }))
      .flush(null, { status: 500, statusText: 'Server Error' });
    let element = await page();

    expect(element.querySelector('dulo-problem-alert')).not.toBeNull();
    button(element, 'Try again')!.click();
    (await expectRequest(people({ limit: '50' }))).flush(peoplePage([LUCIA]));
    element = await page();
    expect(names(element)).toEqual(['Lucía Hernández García (Lucha)']);
  });

  it('speaks Bulgarian', async () => {
    await create();
    TestBed.inject(TranslocoService).setActiveLang('bg');
    http.expectOne(people({ limit: '50' })).flush(peoplePage([UNNAMED, IVAN]));
    const element = await page();

    expect(names(element)).toEqual(['Човек без име', 'Иван Петров']);
    expect(facts(element, 'Иван Петров')).toEqual(['Мъж']);
    expect(status(element)).toBe('2 души');
  });

  it('links each name to the person’s page, carrying the list’s query', async () => {
    await create('/people?q=dubois');
    http.expectOne(people({ limit: '50', q: 'dubois' })).flush(peoplePage([LUCIA, FRANCOIS]));
    const element = await page();
    const link = element.querySelector<HTMLAnchorElement>('a.name')!;

    expect(link.getAttribute('href')).toBe('/people/p-lucia');
    link.click();
    await settle();

    expect(router.url).toBe('/people/p-lucia');
    expect(router.lastSuccessfulNavigation()?.extras.state).toEqual({
      peopleList: { q: 'dubois' },
    });
  });

  it('offers New person beside the title and in an empty tree, only to those who may create', async () => {
    await create('/people', CREATOR);
    http.expectOne(people({ limit: '50' })).flush(peoplePage([]));
    let element = await page();

    const newLinks = [...element.querySelectorAll('a[href="/people/new"]')];
    expect(newLinks.map((a) => text(a))).toEqual(['New person', 'New person']);
    // Both alike, with the plus.
    expect(newLinks.map((a) => a.querySelector('svg') !== null)).toEqual([true, true]);

    TestBed.resetTestingModule();
    await create('/people', VIEWER);
    http.expectOne(people({ limit: '50' })).flush(peoplePage([]));
    element = await page();
    expect(element.querySelector('a[href="/people/new"]')).toBeNull();
  });

  it('says who was deleted, when the person’s page came back after deleting them', async () => {
    await create('/people', VIEWER, { deletedPerson: { name: 'Lucía Dubois', unlinked: 2 } });
    (await expectRequest(people({ limit: '50' }))).flush(peoplePage(PEOPLE));
    const element = await page();

    expect(text(element.querySelector('.deleted'))).toBe(
      'Lucía Dubois was deleted and removed from 2 records.',
    );
  });
});
