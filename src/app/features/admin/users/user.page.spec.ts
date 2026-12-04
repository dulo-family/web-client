import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { settle } from '../../../../testing/http';
import { provideI18nTesting } from '../../../../testing/i18n';
import {
  ADMIN,
  ADMIN_ME,
  DISABLED,
  EDITOR,
  OBSERVER_ME,
  PENDING,
  PROVIDERS,
  ROOT,
  ROOT_ME,
  provideCurrentUser,
} from '../../../../testing/users';
import { API_BASE_URL, AdminUser, Me } from '../../../core/api/api';
import { AuthService } from '../../../core/auth/auth.service';
import { CurrentUser } from '../../../core/auth/current-user';
import { UnsavedChanges } from '../../../core/unsaved/unsaved-changes';
import { ConfirmDialog } from '../../../ui/dialog/confirm-dialog';
import { UserTotals } from './user-totals';
import { UserPage } from './user.page';

const API = 'http://api.test/api/v1';

describe('UserPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<UserPage>;
  const refreshTotals = vi.fn();

  function create(me: Me, user: AdminUser, state?: unknown): void {
    refreshTotals.mockReset().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        { provide: AuthService, useValue: { userId: signal(me.id) } },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: user.id })) } },
        { provide: UserTotals, useValue: { refresh: refreshTotals } },
        provideCurrentUser(me),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    if (state) {
      TestBed.inject(Location).replaceState(`/admin/users/${user.id}`, '', state);
    }
    fixture = TestBed.createComponent(UserPage);
    TestBed.tick();
  }

  async function open(me: Me, user: AdminUser, state?: unknown): Promise<HTMLElement> {
    create(me, user, state);
    http.expectOne(`${API}/admin/users/${user.id}`).flush(user);
    http.expectOne(`${API}/identity-providers`).flush(PROVIDERS);
    return page();
  }

  afterEach(() => {
    http.verify();
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  async function page(): Promise<HTMLElement> {
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();
  const button = (page: HTMLElement, label: string) =>
    [...page.querySelectorAll<HTMLButtonElement>('button')].find((b) => text(b) === label);
  /** The access levels, lowest first: label, chosen, can't be picked. */
  const levels = (page: HTMLElement) =>
    [...page.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
      .map(
        (radio) =>
          `${text(radio.querySelector('.label'))}${radio.getAttribute('aria-checked') === 'true' ? ' ✓' : ''}${radio.disabled ? ' (disabled)' : ''}`,
      )
      .reverse();
  const tags = (page: HTMLElement) =>
    [...page.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
      .map((radio) => text(radio.querySelector('.tag')) ?? null)
      .reverse();
  const level = (page: HTMLElement, label: string) =>
    [...page.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find(
      (radio) => text(radio.querySelector('.label')) === label,
    )!;
  /** The summary's rows: label and value. */
  const summary = (page: HTMLElement) =>
    [...page.querySelectorAll('.summary .row')].map((row) => [
      text(row.querySelector('dt')),
      text(row.querySelector('dd')),
    ]);
  const levelNotes = (page: HTMLElement) =>
    [...page.querySelectorAll('#user-level-notes p')].map((p) => text(p));
  it('shows a blurred placeholder while the user loads', () => {
    create(ROOT_ME, EDITOR);
    TestBed.tick();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('h1')?.getAttribute('aria-busy')).toBe('true');
    expect(text(element.querySelector('h1'))).toBe('A family member');
    expect(element.querySelector('.content')?.hasAttribute('inert')).toBe(true);

    http.expectOne(`${API}/admin/users/ed`).flush(EDITOR);
    http.expectOne(`${API}/identity-providers`).flush(PROVIDERS);
  });

  it('shows the user, their status and access level', async () => {
    const element = await open(ROOT_ME, EDITOR);

    expect(text(element.querySelector('h1'))).toBe('Edna');
    expect(element.querySelector('h1')?.getAttribute('aria-busy')).toBeNull();
    expect(element.querySelector('a[href="/admin/users"]')).not.toBeNull();
    expect(summary(element)).toEqual([
      ['Signs in with', 'PocketID'],
      ['First sign-in', expect.stringMatching(/^Oct 12, 2026/)],
      ['Last sign-in', expect.stringMatching(/^Nov 30, 2026/)],
    ]);
    expect(text(element.querySelector('.status'))).toBe(
      'Active Edna can use Dulo with the access level selected below.',
    );
    // Viewer from the provider, Editor by hand.
    expect(levels(element)).toEqual(['Viewer', 'Contributor', 'Editor ✓', 'Administrator']);
    expect(tags(element)).toEqual(['From the identity provider', 'Included', null, null]);
    expect(text(level(element, 'Editor').querySelector('.description'))).toBe(
      '+ Deletes records, sees the change history',
    );
    // Nothing below Viewer, so nothing to explain.
    expect(levelNotes(element)).toEqual([]);
    expect(button(element, 'Save')?.disabled).toBe(true);
  });

  it('leaves the first sign-in out when it isn’t known', async () => {
    const element = await open(ROOT_ME, {
      ...EDITOR,
      email: 'edna@example.com',
      firstSignIn: null,
    });

    expect(summary(element)).toEqual([
      ['Email', 'edna@example.com'],
      ['Signs in with', 'PocketID'],
      ['Last sign-in', expect.stringMatching(/^Nov 30, 2026/)],
    ]);
  });

  it('names one user’s status, not the list’s group', async () => {
    const element = await open(ROOT_ME, PENDING);
    TestBed.inject(TranslocoService).setActiveLang('bg');
    await page();

    expect(text(element.querySelector('.status .badge'))).toBe('Очаква одобрение');
  });

  it('doesn’t offer levels below the one the provider gives', async () => {
    const element = await open(ROOT_ME, { ...EDITOR, claimRoles: ['contributor'] });

    expect(levels(element)).toEqual([
      'Viewer (disabled)',
      'Contributor',
      'Editor ✓',
      'Administrator',
    ]);
    // Viewer is part of Editor, even though it can't be picked.
    expect(tags(element)).toEqual(['Included', 'From the identity provider', null, null]);
    expect(levelNotes(element)).toEqual([
      'The identity provider gives this user Contributor at every sign-in, so lower levels can’t be chosen here.',
    ]);
  });

  it('offers no access when the provider gives no level', async () => {
    let element = await open(ROOT_ME, DISABLED);

    expect(levels(element)).toEqual([
      'No access ✓',
      'Viewer',
      'Contributor',
      'Editor',
      'Administrator',
    ]);
    expect(text(level(element, 'No access').querySelector('.description'))).toBe(
      'Can sign in, but can’t see the family tree',
    );
    expect(tags(element)).toEqual([null, null, null, null, null]);

    level(element, 'Contributor').click();
    element = await page();
    expect(levels(element)[2]).toBe('Contributor ✓');
    button(element, 'Save')!.click();
    const request = http.expectOne({ method: 'PATCH', url: `${API}/admin/users/gone` });
    expect(request.request.body).toEqual({ manualRoles: ['contributor'] });
    request.flush({ ...DISABLED, manualRoles: ['contributor'], version: 2 });
  });

  it('saves the level against the version it read', async () => {
    let element = await open(ROOT_ME, EDITOR);

    level(element, 'Administrator').click();
    element = await page();
    expect(levels(element)).toEqual(['Viewer', 'Contributor', 'Editor', 'Administrator ✓']);
    button(element, 'Save')!.click();

    const request = http.expectOne({ method: 'PATCH', url: `${API}/admin/users/ed` });
    expect(request.request.headers.get('If-Match')).toBe('"1"');
    expect(request.request.body).toEqual({ manualRoles: ['admin'] });
    const saved = { ...EDITOR, manualRoles: ['admin'], version: 2 };
    request.flush(saved);
    element = await page();

    expect(text(element.querySelector('[role="status"]'))).toBe('Access level saved.');
    expect(button(element, 'Save')?.disabled).toBe(true);
    // The status stays, so the counts do too.
    expect(refreshTotals).not.toHaveBeenCalled();
  });

  it('assigns nothing by hand when the provider’s level is picked, and keeps other roles', async () => {
    let element = await open(ROOT_ME, { ...EDITOR, manualRoles: ['editor', 'from-before'] });

    level(element, 'Viewer').click();
    element = await page();
    button(element, 'Save')!.click();

    const request = http.expectOne({ method: 'PATCH', url: `${API}/admin/users/ed` });
    expect(request.request.body).toEqual({ manualRoles: ['from-before'] });
    request.flush({ ...EDITOR, manualRoles: ['from-before'], version: 2 });
  });

  it('asks before disabling a user, and disables them when confirmed', async () => {
    let element = await open(ROOT_ME, EDITOR);
    const confirm = vi.spyOn(TestBed.inject(ConfirmDialog), 'confirm').mockResolvedValue(false);

    button(element, 'Disable')!.click();
    await page();
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Disable Edna?', confirm: 'Disable', cancel: 'Cancel' }),
    );
    http.expectNone({ method: 'PATCH' });

    confirm.mockResolvedValue(true);
    button(element, 'Disable')!.click();
    await settle();
    const request = http.expectOne({ method: 'PATCH', url: `${API}/admin/users/ed` });
    expect(request.request.body).toEqual({ status: 'disabled' });
    request.flush({ ...EDITOR, status: 'disabled', version: 2 });
    await settle();
    element = await page();

    expect(text(element.querySelector('.status'))).toContain('Disabled');
    expect(button(element, 'Reactivate')).toBeDefined();
  });

  it('approves without asking', async () => {
    let element = await open(ROOT_ME, PENDING);
    const confirm = vi.spyOn(TestBed.inject(ConfirmDialog), 'confirm');

    button(element, 'Approve')!.click();
    const request = http.expectOne({ method: 'PATCH', url: `${API}/admin/users/new` });
    expect(request.request.body).toEqual({ status: 'active' });
    expect(request.request.headers.get('If-Match')).toBe('"4"');
    request.flush({ ...PENDING, status: 'active', version: 5 });
    element = await page();

    expect(confirm).not.toHaveBeenCalled();
    expect(button(element, 'Disable')).toBeDefined();
    // The navigation's count of users waiting for approval follows.
    expect(refreshTotals).toHaveBeenCalled();
  });

  it.each([
    ['waits for approval', PENDING, true],
    ['is disabled', DISABLED, true],
    ['is active', EDITOR, false],
  ])('offers to delete a user who %s', async (_, user, offered) => {
    const element = await open(ROOT_ME, user);

    expect(button(element, 'Delete') !== undefined).toBe(offered);
  });

  it('asks before deleting a user, deletes them and goes back to the list', async () => {
    let element = await open(ROOT_ME, DISABLED, { usersList: { status: 'disabled' } });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const confirm = vi.spyOn(TestBed.inject(ConfirmDialog), 'confirm').mockResolvedValue(false);

    button(element, 'Delete')!.click();
    await settle();
    expect(confirm).toHaveBeenCalledWith({
      title: 'Delete Gil Gone?',
      message:
        'Gil Gone’s account will be removed. What they added to the family tree stays. If they sign in again, they will get a new account.',
      confirm: 'Delete',
      cancel: 'Cancel',
    });
    http.expectNone({ method: 'DELETE' });

    confirm.mockResolvedValue(true);
    // A level not saved yet goes with the user, so leaving doesn't ask about it.
    level(element, 'Viewer').click();
    element = await page();
    expect(TestBed.inject(UnsavedChanges).any()).toBe(true);
    button(element, 'Delete')!.click();
    await settle();
    const request = http.expectOne({ method: 'DELETE', url: `${API}/admin/users/gone` });
    expect(request.request.headers.get('If-Match')).toBe('"1"');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await settle();

    expect(TestBed.inject(UnsavedChanges).any()).toBe(false);
    // The navigation's count of users waiting for approval follows.
    expect(refreshTotals).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/admin/users'], {
      queryParams: { status: 'disabled' },
    });
  });

  it('stays on the page when deleting fails', async () => {
    let element = await open(ROOT_ME, PENDING);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    vi.spyOn(TestBed.inject(ConfirmDialog), 'confirm').mockResolvedValue(true);

    button(element, 'Delete')!.click();
    await settle();
    http
      .expectOne({ method: 'DELETE', url: `${API}/admin/users/new` })
      .flush(
        { type: 'urn:dulo:problem:concurrent-modification', status: 412 },
        { status: 412, statusText: 'Precondition Failed' },
      );
    await settle();
    element = await page();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Someone else changed this',
    );
    expect(navigate).not.toHaveBeenCalled();
    expect(refreshTotals).not.toHaveBeenCalled();
  });

  it('leads back to the list it was opened from', async () => {
    const element = await open(ROOT_ME, EDITOR, { usersList: { status: 'active', q: 'edna' } });

    expect(element.querySelector('.back')?.getAttribute('href')).toBe(
      '/admin/users?status=active&q=edna',
    );
  });

  it('keeps an unsaved level when the status changes', async () => {
    let element = await open(ROOT_ME, PENDING);

    level(element, 'Editor').click();
    element = await page();
    button(element, 'Approve')!.click();
    http
      .expectOne({ method: 'PATCH', url: `${API}/admin/users/new` })
      .flush({ ...PENDING, status: 'active', version: 5 });
    element = await page();

    expect(levels(element)[2]).toBe('Editor ✓');
    button(element, 'Save')!.click();
    const request = http.expectOne({ method: 'PATCH', url: `${API}/admin/users/new` });
    expect(request.request.headers.get('If-Match')).toBe('"5"');
    expect(request.request.body).toEqual({ manualRoles: ['editor'] });
    request.flush({ ...PENDING, status: 'active', manualRoles: ['editor'], version: 6 });
  });

  it('says why nobody changes their own status', async () => {
    const element = await open(ADMIN_ME, ADMIN);

    expect(element.textContent).toContain('This is you.');
    expect(button(element, 'Disable')).toBeUndefined();
    // Your own level can still change.
    expect(levels(element)).toEqual(['Viewer', 'Contributor', 'Editor', 'Administrator ✓']);
  });

  it('asks before you take yourself out of the administration', async () => {
    let element = await open(ADMIN_ME, ADMIN);
    const confirm = vi.spyOn(TestBed.inject(ConfirmDialog), 'confirm').mockResolvedValue(false);
    const reload = vi.spyOn(TestBed.inject(CurrentUser), 'reload');

    level(element, 'Editor').click();
    element = await page();
    button(element, 'Save')!.click();
    await settle();
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Remove your own administration rights?' }),
    );
    http.expectNone({ method: 'PATCH' });

    confirm.mockResolvedValue(true);
    button(element, 'Save')!.click();
    await settle();
    http
      .expectOne({ method: 'PATCH', url: `${API}/admin/users/gate` })
      .flush({ ...ADMIN, manualRoles: ['editor'], version: 2 });
    await settle();
    await page();

    // Your own level decides what the app shows you, and which pages you may open.
    expect(reload).toHaveBeenCalled();
  });

  it('shows root that their level doesn’t matter', async () => {
    const element = await open(ROOT_ME, ROOT);

    expect(element.textContent).toContain('This is you.');
    expect(levelNotes(element)).toContain(
      'As the owner, Rosa Root may do everything, regardless of their level.',
    );
    expect(levels(element).every((label) => label.endsWith('(disabled)'))).toBe(true);
    expect(button(element, 'Save')).toBeUndefined();
  });

  it('says why root’s status and level can’t change', async () => {
    const element = await open(ADMIN_ME, ROOT);

    expect(element.textContent).toContain('As the owner, Rosa Root is always active.');
    expect(button(element, 'Disable')).toBeUndefined();
    expect(levels(element).every((label) => label.endsWith('(disabled)'))).toBe(true);
    expect(button(element, 'Save')).toBeUndefined();
  });

  it('doesn’t offer to delete without access to the administration', async () => {
    const element = await open(OBSERVER_ME, DISABLED);

    expect(button(element, 'Reactivate')).toBeUndefined();
    expect(button(element, 'Delete')).toBeUndefined();
  });

  it('is read-only without edit access to the administration', async () => {
    const element = await open(OBSERVER_ME, EDITOR);

    expect(element.textContent).toContain('you can’t change them');
    expect(button(element, 'Disable')).toBeUndefined();
    expect(button(element, 'Save')).toBeUndefined();
    expect(levels(element)).toEqual([
      'Viewer (disabled)',
      'Contributor (disabled)',
      'Editor ✓ (disabled)',
      'Administrator (disabled)',
    ]);
  });

  it('says when someone else changed the user first, and reloads them', async () => {
    let element = await open(ROOT_ME, EDITOR);

    level(element, 'Administrator').click();
    element = await page();
    button(element, 'Save')!.click();
    http
      .expectOne({ method: 'PATCH', url: `${API}/admin/users/ed` })
      .flush(
        { type: 'urn:dulo:problem:concurrent-modification', status: 412 },
        { status: 412, statusText: 'Precondition Failed' },
      );
    element = await page();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Someone else changed this',
    );

    button(element, 'Reload')!.click();
    TestBed.tick();
    http.expectOne(`${API}/admin/users/ed`).flush({ ...EDITOR, manualRoles: [], version: 2 });
    element = await page();

    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(levels(element)[0]).toBe('Viewer ✓');
    expect(button(element, 'Save')?.disabled).toBe(true);
  });

  it('says when the user doesn’t exist', async () => {
    create(ROOT_ME, EDITOR);
    http
      .expectOne(`${API}/admin/users/ed`)
      .flush(
        { type: 'urn:dulo:problem:not-found', status: 404 },
        { status: 404, statusText: 'Not Found' },
      );
    http.expectOne(`${API}/identity-providers`).flush(PROVIDERS);
    const element = await page();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('no longer exists');
    expect(element.querySelector('h1')?.getAttribute('aria-busy')).toBeNull();
    expect(element.querySelector('a[href="/admin/users"]')).not.toBeNull();
  });
});
