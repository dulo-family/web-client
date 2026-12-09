import { Location } from '@angular/common';
import { HttpRequest, provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { settle } from '../../../../testing/http';
import { provideI18nTesting } from '../../../../testing/i18n';
import {
  ADMIN,
  DISABLED,
  EDITOR,
  OBSERVER_ME,
  PENDING,
  PENDING_ADMIN,
  PROVIDERS,
  ROOT,
  ROOT_ME,
  USERS,
  countsOf,
  provideCurrentUser,
  usersPage,
} from '../../../../testing/users';
import { API_BASE_URL, IdentityProvider, Me } from '../../../core/api/api';
import { AuthService } from '../../../core/auth/auth.service';
import { UserTotals } from './user-totals';
import { SEARCH_DELAY } from '../../../core/api/list-address';
import { UsersPage } from './users.page';

const API = 'http://api.test/api/v1';
const USERS_URL = `${API}/admin/users`;
const ACTIVE = [ROOT, ADMIN, EDITOR];
const WAITING = [PENDING, PENDING_ADMIN];
const ALL_COUNTS = countsOf(USERS);
const TWO_PROVIDERS: IdentityProvider[] = [
  ...PROVIDERS,
  {
    id: 'google',
    displayName: 'Google',
    type: 'google',
    signInPath: '/oauth2/authorization/google',
  },
];

@Component({ template: '<p>user</p>' })
class UserStub {}

describe('UsersPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  async function create(me: Me, url = '/admin/users'): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([
          { path: 'admin/users', component: UsersPage },
          { path: 'admin/users/:id', component: UserStub },
        ]),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        { provide: AuthService, useValue: { userId: signal(me.id) } },
        { provide: SEARCH_DELAY, useValue: 0 },
        provideCurrentUser(me),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
  }

  afterEach(() => http.verify());

  /** Matches `GET /admin/users` with exactly these query parameters. */
  const users =
    (params: Record<string, string>) =>
    (request: HttpRequest<unknown>): boolean =>
      request.method === 'GET' &&
      request.url === USERS_URL &&
      request.params.keys().length === Object.keys(params).length &&
      Object.entries(params).every(([key, value]) => request.params.get(key) === value);

  /** Waits for the request, which may follow a navigation or another answer. */
  const expectRequest = (match: (request: HttpRequest<unknown>) => boolean): Promise<TestRequest> =>
    vi.waitFor(() => http.expectOne(match));

  /** Answers the unfiltered counts, the providers and the first page of a tab. */
  async function answer(
    status: 'pending' | 'active' | 'disabled',
    items: typeof USERS,
    providers: IdentityProvider[] = PROVIDERS,
  ): Promise<void> {
    http.expectOne(users({ limit: '1' })).flush(usersPage([ROOT], { counts: ALL_COUNTS }));
    http.expectOne(`${API}/identity-providers`).flush(providers);
    (await expectRequest(users({ status, limit: '50' }))).flush(
      usersPage(items, { counts: ALL_COUNTS }),
    );
  }

  async function page(): Promise<HTMLElement> {
    await settle();
    await harness.fixture.whenStable();
    return harness.routeNativeElement!;
  }

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();
  const names = (page: HTMLElement) =>
    [...page.querySelectorAll('.users .name')].map((name) => text(name));
  const row = (page: HTMLElement, name: string) =>
    [...page.querySelectorAll<HTMLElement>('li.user')].find(
      (li) => text(li.querySelector('.name')) === name,
    )!;
  const tabs = (page: HTMLElement) =>
    [...page.querySelectorAll<HTMLAnchorElement>('.tabs a')].map((tab) => ({
      text: text(tab),
      current: tab.getAttribute('aria-current') === 'page',
    }));
  const button = (page: HTMLElement, label: string) =>
    [...page.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => text(b)?.startsWith(label) === true,
    );
  const select = (page: HTMLElement, label: string) => {
    const field = [...page.querySelectorAll('dulo-select-field')].find(
      (f) => text(f.querySelector('label')) === label,
    );
    return field?.querySelector('select') ?? null;
  };
  const choose = (select: HTMLSelectElement, value: string) => {
    select.value = value;
    select.dispatchEvent(new Event('change'));
  };
  const status = (page: HTMLElement) => text(page.querySelector('[role="status"]'));
  /** The labels of the filters marked as set. */
  const marked = (page: HTMLElement) =>
    [...page.querySelectorAll('.is-active label')].map((label) => text(label));
  const clearLink = (page: HTMLElement) =>
    page.querySelector<HTMLButtonElement>('.clear-line button');

  it('shows a blurred placeholder while the users load', async () => {
    await create(ROOT_ME);
    TestBed.tick();
    const element = harness.routeNativeElement!;

    const results = element.querySelector('.results')!;
    expect(results.getAttribute('aria-busy')).toBe('true');
    expect(results.hasAttribute('inert')).toBe(true);
    expect(element.textContent).toContain('A family member');
    await answer('pending', WAITING);
  });

  it('opens on those waiting for approval when someone waits, with the counts on the tabs', async () => {
    await create(ROOT_ME);
    await answer('pending', WAITING);
    const element = await page();

    expect(element.querySelector('.results')!.getAttribute('aria-busy')).toBeNull();
    expect(tabs(element)).toEqual([
      { text: 'Waiting for approval 2', current: true },
      { text: 'Active 3', current: false },
      { text: 'Disabled 1', current: false },
    ]);
    expect(names(element)).toEqual(['new@example.com', 'Bea Boss']);
    expect(status(element)).toBe('2 users');
    // The name is the email, so it isn't repeated.
    expect(row(element, 'new@example.com').querySelector('.email')).toBeNull();
  });

  it('opens on the active users when nobody waits, and shows what it knows of them', async () => {
    await create(ROOT_ME);
    http
      .expectOne(users({ limit: '1' }))
      .flush(usersPage([ROOT], { counts: countsOf([...ACTIVE, DISABLED]) }));
    http.expectOne(`${API}/identity-providers`).flush(PROVIDERS);
    (await expectRequest(users({ status: 'active', limit: '50' }))).flush(usersPage(ACTIVE));
    const element = await page();

    expect(tabs(element)[1]).toEqual({ text: 'Active 3', current: true });
    const rosa = row(element, 'Rosa Root');
    expect(rosa.querySelector('a')?.getAttribute('href')).toBe('/admin/users/root');
    expect([...rosa.querySelectorAll('.tag')].map((tag) => text(tag))).toEqual(['You', 'Owner']);
    expect(text(rosa.querySelector('.email'))).toBe('rosa@example.com');
    const facts = [...rosa.querySelectorAll('.facts li')].map((li) => text(li));
    expect(facts[0]).toBe('Administrator');
    expect(facts[1]).toBe('Signs in with PocketID');
    expect(facts[2]).toMatch(/^Last signed in Nov 30, 2026/);
    // The highest level, from the provider or by hand.
    expect(text(row(element, 'Gus Gate').querySelector('.facts li'))).toBe('Administrator');
    expect(text(row(element, 'Edna').querySelector('.facts li'))).toBe('Editor');
    expect(element.querySelector('.approve')).toBeNull();
  });

  it('asks the server for what the address holds', async () => {
    await create(
      ROOT_ME,
      '/admin/users?status=disabled&q=gil&level=none&provider=pocket&sort=name&order=desc',
    );
    http.expectOne(users({ limit: '1' })).flush(usersPage([ROOT], { counts: ALL_COUNTS }));
    http.expectOne(`${API}/identity-providers`).flush(TWO_PROVIDERS);
    const request = http.expectOne(
      users({
        status: 'disabled',
        limit: '50',
        q: 'gil',
        level: 'none',
        provider: 'pocket',
        sort: 'name',
        order: 'desc',
      }),
    );
    request.flush(usersPage([DISABLED], { counts: { pending: 0, active: 0, disabled: 1 } }));
    const element = await page();

    expect(tabs(element)[2]).toEqual({ text: 'Disabled 1', current: true });
    expect(names(element)).toEqual(['Gil Gone']);
    expect(text(row(element, 'Gil Gone').querySelector('.facts li'))).toBe('No access');
    expect(element.querySelector<HTMLInputElement>('input[type="search"]')!.value).toBe('gil');
    expect(select(element, 'Access level')!.value).toBe('none');
    expect(select(element, 'Signs in with')!.value).toBe('pocket');
    expect(select(element, 'Sort by')!.value).toBe('name:desc');
    // The direction as a triangle after the key: up from the start (oldest, A), down from the end.
    expect([...select(element, 'Sort by')!.options].map((option) => text(option))).toEqual([
      'First sign-in ▴',
      'First sign-in ▾',
      'Name ▴',
      'Name ▾',
      'Last sign-in ▾',
      'Last sign-in ▴',
    ]);
    // Each filter the address sets is marked, and there's something to clear.
    expect(marked(element)).toEqual(['Name or email', 'Access level', 'Signs in with', 'Sort by']);
    expect(text(clearLink(element))).toBe('Clear filters');
    // The tabs keep the filters.
    expect(element.querySelector('.tabs a')!.getAttribute('href')).toBe(
      '/admin/users?status=pending&q=gil&level=none&provider=pocket&sort=name&order=desc',
    );
  });

  it('puts the filters and the order into the address, which asks again', async () => {
    await create(ROOT_ME, '/admin/users?status=active');
    await answer('active', ACTIVE, TWO_PROVIDERS);
    let element = await page();

    // At their defaults: nothing marked, nothing to clear.
    expect(marked(element)).toEqual([]);
    expect(clearLink(element)).toBeNull();

    choose(select(element, 'Access level')!, 'admin');
    (await expectRequest(users({ status: 'active', limit: '50', level: 'admin' }))).flush(
      usersPage([ROOT, ADMIN]),
    );
    expect(router.url).toBe('/admin/users?status=active&level=admin');

    element = await page();
    choose(select(element, 'Signs in with')!, 'google');
    (
      await expectRequest(
        users({ status: 'active', limit: '50', level: 'admin', provider: 'google' }),
      )
    ).flush(usersPage([]));

    element = await page();
    choose(select(element, 'Sort by')!, 'last-sign-in:desc');
    (
      await expectRequest(
        users({
          status: 'active',
          limit: '50',
          level: 'admin',
          provider: 'google',
          sort: 'last-sign-in',
          order: 'desc',
        }),
      )
    ).flush(usersPage([]));
    expect(router.url).toBe(
      '/admin/users?status=active&level=admin&provider=google&sort=last-sign-in&order=desc',
    );

    element = await page();
    choose(select(element, 'Sort by')!, 'first-sign-in:asc');
    (
      await expectRequest(
        users({ status: 'active', limit: '50', level: 'admin', provider: 'google' }),
      )
    ).flush(usersPage([]));
    expect(router.url).toBe('/admin/users?status=active&level=admin&provider=google');

    element = await page();
    choose(select(element, 'Access level')!, '');
    choose(select(element, 'Signs in with')!, '');
    (await expectRequest(users({ status: 'active', limit: '50' }))).flush(usersPage(ACTIVE));
    element = await page();
    expect(marked(element)).toEqual([]);
    // Filter changes don't read the counts for the navigation again.
    http.expectNone(users({ limit: '1' }));
  });

  it('offers the provider filter only when there is more than one provider', async () => {
    await create(ROOT_ME);
    await answer('pending', WAITING);

    expect(select(await page(), 'Signs in with')).toBeNull();
  });

  it('searches once typing stops, replacing the address instead of adding to its history', async () => {
    await create(ROOT_ME, '/admin/users?status=active');
    await answer('active', ACTIVE);
    const navigate = vi.spyOn(router, 'navigate');
    let element = await page();
    const search = element.querySelector<HTMLInputElement>('input[type="search"]')!;

    search.value = 'ros';
    search.dispatchEvent(new Event('input'));
    search.value = 'rosa ';
    search.dispatchEvent(new Event('input'));
    (await expectRequest(users({ status: 'active', limit: '50', q: 'rosa' }))).flush(
      usersPage([ROOT], { counts: { pending: 0, active: 1, disabled: 0 } }),
    );
    await page();

    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0][1]).toMatchObject({ replaceUrl: true });
    expect(router.url).toBe('/admin/users?status=active&q=rosa');
    // What was typed stays, trailing space and all.
    expect(search.value).toBe('rosa ');
    element = await page();
    expect(marked(element)).toEqual(['Name or email']);
    expect(names(element)).toEqual(['Rosa Root']);
    expect(status(element)).toBe('1 user matches');
    expect(tabs(element).map((tab) => tab.text)).toEqual([
      'Waiting for approval 0',
      'Active 1',
      'Disabled 0',
    ]);
  });

  it('says when nothing matches, and clears the filters and the order but keeps the tab', async () => {
    await create(ROOT_ME, '/admin/users?status=active&q=nobody&sort=name');
    http.expectOne(users({ limit: '1' })).flush(usersPage([ROOT], { counts: ALL_COUNTS }));
    http.expectOne(`${API}/identity-providers`).flush(PROVIDERS);
    http
      .expectOne(users({ status: 'active', limit: '50', q: 'nobody', sort: 'name' }))
      .flush(usersPage([]));
    let element = await page();

    expect(text(element.querySelector('.empty p'))).toBe('No users match these filters.');
    expect(status(element)).toBe('No users match');
    element.querySelector<HTMLButtonElement>('.empty button')!.click();
    (await expectRequest(users({ status: 'active', limit: '50' }))).flush(usersPage(ACTIVE));
    element = await page();

    expect(router.url).toBe('/admin/users?status=active');
    expect(marked(element)).toEqual([]);
    expect(clearLink(element)).toBeNull();
    expect(element.querySelector<HTMLInputElement>('input[type="search"]')!.value).toBe('');
    expect(names(element)).toHaveLength(3);
  });

  it('clears the search, the filters and the order with the link under them', async () => {
    await create(ROOT_ME, '/admin/users?status=active&q=gus&level=admin&sort=name');
    http.expectOne(users({ limit: '1' })).flush(usersPage([ROOT], { counts: ALL_COUNTS }));
    http.expectOne(`${API}/identity-providers`).flush(PROVIDERS);
    http
      .expectOne(users({ status: 'active', limit: '50', q: 'gus', level: 'admin', sort: 'name' }))
      .flush(usersPage([ADMIN]));
    let element = await page();
    expect(marked(element)).toEqual(['Name or email', 'Access level', 'Sort by']);

    clearLink(element)!.click();
    (await expectRequest(users({ status: 'active', limit: '50' }))).flush(usersPage(ACTIVE));
    element = await page();

    expect(router.url).toBe('/admin/users?status=active');
    expect(element.querySelector<HTMLInputElement>('input[type="search"]')!.value).toBe('');
    expect(marked(element)).toEqual([]);
    expect(clearLink(element)).toBeNull();
    // Its line stays, so the list doesn't move.
    expect(element.querySelector('.clear-line')).not.toBeNull();
  });

  it('says when a tab is empty without filters', async () => {
    await create(ROOT_ME, '/admin/users?status=disabled');
    await answer('disabled', []);
    const element = await page();

    expect(text(element.querySelector('.empty'))).toBe('Nobody is disabled.');
  });

  it('shows more a page at a time, keeping the rows already shown', async () => {
    await create(ROOT_ME, '/admin/users?status=active');
    http.expectOne(users({ limit: '1' })).flush(usersPage([ROOT], { counts: ALL_COUNTS }));
    http.expectOne(`${API}/identity-providers`).flush(PROVIDERS);
    http
      .expectOne(users({ status: 'active', limit: '50' }))
      .flush(usersPage([ROOT, ADMIN], { next: 'c1', counts: ALL_COUNTS, total: 3 }));
    let element = await page();
    expect(text(element.querySelector('.more .shown'))).toBe('2 of 3 shown');

    button(element, 'Show more')!.click();
    expect(button(element, 'Show more')!.disabled).toBe(false);
    element = await page();
    const more = http.expectOne(users({ status: 'active', limit: '50', after: 'c1' }));
    expect(button(element, 'Show more')!.disabled).toBe(true);
    more.flush(usersPage([EDITOR], { counts: ALL_COUNTS }));
    element = await page();

    expect(names(element)).toEqual(['Rosa Root', 'Gus Gate', 'Edna']);
    expect(button(element, 'Show more')).toBeUndefined();
  });

  it('approves a waiting user from the list, who moves to the active tab', async () => {
    await create(ROOT_ME);
    await answer('pending', WAITING);
    let element = await page();
    const totals = TestBed.inject(UserTotals);
    expect(totals.waiting()).toBe(2);

    const approve = row(element, 'new@example.com').querySelector<HTMLButtonElement>(
      '.approve button',
    )!;
    expect(text(approve)).toBe('Approve new@example.com');
    approve.click();
    const request = http.expectOne({ method: 'PATCH', url: `${API}/admin/users/new` });
    expect(request.request.headers.get('If-Match')).toBe('"4"');
    expect(request.request.body).toEqual({ status: 'active' });
    request.flush({ ...PENDING, status: 'active', version: 5 });
    (await expectRequest(users({ limit: '1' }))).flush(
      usersPage([ROOT], { counts: { pending: 1, active: 4, disabled: 1 } }),
    );
    element = await page();

    expect(names(element)).toEqual(['Bea Boss']);
    expect(tabs(element).map((tab) => tab.text)).toEqual([
      'Waiting for approval 1',
      'Active 4',
      'Disabled 1',
    ]);
    expect(totals.waiting()).toBe(1);
  });

  it('says when someone else changed the user first, and reads the list again', async () => {
    await create(ROOT_ME, '/admin/users?status=pending');
    await answer('pending', WAITING);
    let element = await page();

    row(element, 'new@example.com').querySelector<HTMLButtonElement>('.approve button')!.click();
    http
      .expectOne({ method: 'PATCH', url: `${API}/admin/users/new` })
      .flush(
        { type: 'urn:dulo:problem:concurrent-modification', status: 412 },
        { status: 412, statusText: 'Precondition Failed' },
      );
    element = await page();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Someone else changed this',
    );
    button(element, 'Reload')!.click();
    (await expectRequest(users({ status: 'pending', limit: '50' }))).flush(usersPage(WAITING));
    http.expectOne(users({ limit: '1' })).flush(usersPage([ROOT], { counts: ALL_COUNTS }));
    element = await page();
    expect(element.querySelector('[role="alert"]')).toBeNull();
  });

  it('offers no approval without edit access to the administration', async () => {
    await create(OBSERVER_ME);
    await answer('pending', WAITING);
    const element = await page();

    expect(element.textContent).toContain('you can’t change them');
    expect(element.querySelector('.approve')).toBeNull();
  });

  it('says why the users can’t be loaded and tries again', async () => {
    await create(ROOT_ME, '/admin/users?status=active');
    http.expectOne(users({ limit: '1' })).flush(usersPage([ROOT], { counts: ALL_COUNTS }));
    http.expectOne(`${API}/identity-providers`).flush(PROVIDERS);
    http.expectOne(users({ status: 'active', limit: '50' })).error(new ProgressEvent('error'));
    let element = await page();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Can’t reach the Dulo server.',
    );
    element.querySelector<HTMLButtonElement>('.load-error button')!.click();
    (await expectRequest(users({ status: 'active', limit: '50' }))).flush(usersPage(ACTIVE));
    http.expectOne(users({ limit: '1' })).flush(usersPage([ROOT], { counts: ALL_COUNTS }));
    element = await page();

    expect(names(element)).toHaveLength(3);
  });

  it('opens a user with the list’s address, for the link back', async () => {
    await create(ROOT_ME, '/admin/users?status=active&q=rosa');
    http.expectOne(users({ limit: '1' })).flush(usersPage([ROOT], { counts: ALL_COUNTS }));
    http.expectOne(`${API}/identity-providers`).flush(PROVIDERS);
    http.expectOne(users({ status: 'active', limit: '50', q: 'rosa' })).flush(usersPage([ROOT]));
    const element = await page();

    row(element, 'Rosa Root').querySelector('a')!.click();
    await page();

    expect(router.url).toBe('/admin/users/root');
    expect(TestBed.inject(Location).getState()).toMatchObject({
      usersList: { status: 'active', q: 'rosa' },
    });
  });
});
