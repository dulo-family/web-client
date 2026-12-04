import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideI18nTesting } from '../../../../testing/i18n';
import {
  OBSERVER_ME,
  PENDING,
  PROVIDERS,
  ROOT_ME,
  USERS,
  provideCurrentUser,
  usersPage,
} from '../../../../testing/users';
import { API_BASE_URL, Me } from '../../../core/api/api';
import { AuthService } from '../../../core/auth/auth.service';
import { UserList } from './user-list';
import { UsersPage } from './users.page';

const API = 'http://api.test/api/v1';

describe('UsersPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<UsersPage>;

  function create(me: Me): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        { provide: AuthService, useValue: { userId: signal(me.id) } },
        provideCurrentUser(me),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UsersPage);
    TestBed.tick();
  }

  function answer(): void {
    http.expectOne(`${API}/admin/users?limit=200`).flush(usersPage(USERS));
    http.expectOne(`${API}/identity-providers`).flush(PROVIDERS);
  }

  afterEach(() => http.verify());

  async function page(): Promise<HTMLElement> {
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const groups = (page: HTMLElement) =>
    [...page.querySelectorAll('section')].map((section) => ({
      title: section.querySelector('h2')?.textContent?.replace(/\s+/g, ' ').trim(),
      names: [...section.querySelectorAll('.name')].map((name) => name.textContent?.trim()),
    }));
  const row = (page: HTMLElement, name: string) =>
    [...page.querySelectorAll<HTMLElement>('li.user')].find(
      (li) => li.querySelector('.name')?.textContent?.trim() === name,
    )!;
  const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();
  const approveButton = (row: HTMLElement) =>
    row.querySelector<HTMLButtonElement>('.approve button');

  it('shows a blurred placeholder while the users load', async () => {
    create(ROOT_ME);
    // Not whenStable(): it would wait for the requests.
    TestBed.tick();
    const element = fixture.nativeElement as HTMLElement;

    const groupsElement = element.querySelector('.groups')!;
    expect(groupsElement.getAttribute('aria-busy')).toBe('true');
    expect(groupsElement.hasAttribute('inert')).toBe(true);
    expect(element.textContent).toContain('A family member');
    answer();
  });

  it('lists those waiting for approval first, then the active and the disabled users', async () => {
    create(ROOT_ME);
    answer();
    const element = await page();

    expect(element.querySelector('.groups')!.getAttribute('aria-busy')).toBeNull();
    expect(groups(element)).toEqual([
      { title: 'Waiting for approval 2', names: ['new@example.com', 'Bea Boss'] },
      { title: 'Active 3', names: ['Rosa Root', 'Gus Gate', 'Edna'] },
      { title: 'Disabled 1', names: ['Gil Gone'] },
    ]);

    const rosa = row(element, 'Rosa Root');
    expect(rosa.querySelector('a')?.getAttribute('href')).toBe('/admin/users/root');
    expect([...rosa.querySelectorAll('.tag')].map((tag) => tag.textContent?.trim())).toEqual([
      'You',
      'Owner',
    ]);
    expect(rosa.querySelector('.email')?.textContent).toBe('rosa@example.com');
    const facts = [...rosa.querySelectorAll('.facts li')].map((li) => li.textContent?.trim());
    expect(facts[0]).toBe('Administrator');
    expect(facts[1]).toBe('Signs in with PocketID');
    expect(facts[2]).toMatch(/^Last signed in Nov 30, 2026/);

    // The highest level, from the provider or by hand.
    expect(text(row(element, 'Gus Gate').querySelector('.facts li'))).toBe('Administrator');
    expect(text(row(element, 'Edna').querySelector('.facts li'))).toBe('Editor');
    expect(text(row(element, 'Gil Gone').querySelector('.facts li'))).toBe('No access');
    // The name is the email, so it isn't repeated.
    expect(row(element, 'new@example.com').querySelector('.email')).toBeNull();
    expect(approveButton(row(element, 'Edna'))).toBeNull();
  });

  it('approves a waiting user from the list', async () => {
    create(ROOT_ME);
    answer();
    let element = await page();
    const list = TestBed.inject(UserList);
    expect(list.waiting()).toBe(2);

    const approve = approveButton(row(element, 'new@example.com'))!;
    expect(approve.textContent?.replace(/\s+/g, ' ').trim()).toBe('Approve new@example.com');
    approve.click();
    const request = http.expectOne({ method: 'PATCH', url: `${API}/admin/users/new` });
    expect(request.request.headers.get('If-Match')).toBe('"4"');
    expect(request.request.body).toEqual({ status: 'active' });
    request.flush({ ...PENDING, status: 'active', version: 5 });
    element = await page();

    expect(list.waiting()).toBe(1);
    expect(groups(element)[0]).toEqual({ title: 'Waiting for approval 1', names: ['Bea Boss'] });
    expect(groups(element)[1].names).toContain('new@example.com');
  });

  it('says when someone else changed the user first, and reads the list again', async () => {
    create(ROOT_ME);
    answer();
    let element = await page();

    approveButton(row(element, 'new@example.com'))!.click();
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
    [...element.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Reload')!
      .click();
    http.expectOne(`${API}/admin/users?limit=200`).flush(usersPage(USERS));
    element = await page();
    expect(element.querySelector('[role="alert"]')).toBeNull();
  });

  it('offers no approval without edit access to the administration', async () => {
    create(OBSERVER_ME);
    answer();
    const element = await page();

    expect(element.textContent).toContain('you can’t change them');
    expect(element.querySelector('.approve')).toBeNull();
  });

  it('says why the users can’t be loaded and tries again', async () => {
    create(ROOT_ME);
    http.expectOne(`${API}/admin/users?limit=200`).error(new ProgressEvent('error'));
    http.expectOne(`${API}/identity-providers`).flush(PROVIDERS);
    let element = await page();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Can’t reach the Dulo server.',
    );
    element.querySelector<HTMLButtonElement>('.load-error button')!.click();
    http.expectOne(`${API}/admin/users?limit=200`).flush(usersPage(USERS));
    element = await page();

    expect(groups(element)).toHaveLength(3);
  });
});
