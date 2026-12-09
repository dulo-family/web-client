import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { settle } from '../../../testing/http';
import { provideI18nTesting } from '../../../testing/i18n';
import { ME, VIEWER } from '../../../testing/me';
import { DISABLED, PENDING, PENDING_ADMIN, ROOT, usersPage } from '../../../testing/users';
import { API_BASE_URL, AdminUser, Me } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { CurrentUser } from '../../core/auth/current-user';
import { permissionGuard } from '../../core/auth/permission.guard';
import { UnsavedChanges } from '../../core/unsaved/unsaved-changes';
import { ConfirmDialog } from '../../ui/dialog/confirm-dialog';
import { ShellPage } from './shell.page';

const ME_URL = 'http://api.test/api/v1/me';
const USERS_URL = 'http://api.test/api/v1/admin/users?limit=1';

@Component({ template: '<p>page</p>' })
class Page {}

describe('ShellPage', () => {
  const signOut = vi.fn();
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    signOut.mockReset().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        { provide: AuthService, useValue: { userId: signal('u1'), signOut } },
        provideRouter([
          {
            path: '',
            component: ShellPage,
            children: [
              { path: '', pathMatch: 'full', component: Page },
              {
                path: 'admin/:page',
                canActivate: [permissionGuard('administration', 'view')],
                runGuardsAndResolvers: 'always',
                component: Page,
              },
            ],
          },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  /** Answers the shell's reads of the user counts (administrators only), with no one waiting. */
  async function answerUsers(users: AdminUser[] = [ROOT]): Promise<void> {
    http.match(USERS_URL).forEach((request) => request.flush(usersPage(users)));
    await settle();
    await harness.fixture.whenStable();
  }

  async function open(me: Me, users?: AdminUser[]): Promise<HTMLElement> {
    await harness.navigateByUrl('/');
    http.expectOne(ME_URL).flush(me);
    await harness.fixture.whenStable();
    await answerUsers(users);
    return harness.routeNativeElement!.closest('dulo-shell-page') ?? harness.fixture.nativeElement;
  }

  const rail = (shell: HTMLElement) => shell.querySelector<HTMLElement>('.rail')!;
  const links = (root: Element) =>
    [...root.querySelectorAll<HTMLAnchorElement>('nav a')].map((a) => a.textContent?.trim());

  it('shows the page in the frame, with home marked as the current page', async () => {
    const shell = await open(VIEWER);

    expect(shell.querySelector('main')?.textContent).toContain('page');
    const home = rail(shell).querySelector('nav a')!;
    expect(home.textContent).toContain('Home');
    expect(home.getAttribute('aria-current')).toBe('page');
  });

  it('shows the administration only to users who may view it', async () => {
    expect(links(rail(await open(VIEWER)))).toEqual(['Home', 'People']);
  });

  it('shows each record page to users who may view its records', async () => {
    const placesToo = {
      ...VIEWER,
      permissions: [...VIEWER.permissions, { feature: 'places', access: ['view'] }],
    };
    expect(links(rail(await open(placesToo)))).toEqual(['Home', 'People', 'Places']);
  });

  it('lists the family tree’s records and the administration pages for administrators', async () => {
    const shell = await open(ME);

    const sections = [...rail(shell).querySelectorAll('h2')].map((h2) => h2.textContent?.trim());
    expect(sections).toEqual(['Family tree', 'Administration']);
    expect(links(rail(shell))).toEqual(['Home', 'People', 'Users', 'Tree settings', 'About']);
  });

  it('shows the family tree’s records only to users who may view them', async () => {
    const shell = await open({ ...VIEWER, permissions: [] });

    expect(rail(shell).querySelector('h2')).toBeNull();
    expect(links(rail(shell))).toEqual(['Home']);
  });

  it('shows administrators how many users wait for approval, read again on every page change', async () => {
    const shell = await open(ME, [ROOT, PENDING, DISABLED, PENDING_ADMIN]);
    const users = () => rail(shell).querySelector<HTMLAnchorElement>('a[href="/admin/users"]')!;

    expect(users().querySelector('.badge')?.textContent?.trim()).toBe('2');
    expect(users().querySelector('.visually-hidden')?.textContent?.trim()).toBe(
      '2 users waiting for approval',
    );

    await harness.navigateByUrl('/admin/tree');
    await answerUsers([ROOT, PENDING]);
    expect(users().querySelector('.badge')?.textContent?.trim()).toBe('1');

    await harness.navigateByUrl('/');
    await answerUsers([ROOT]);
    expect(users().querySelector('.badge')).toBeNull();
  });

  it('doesn’t read the counts again when only the query changes, such as a list’s filters', async () => {
    await open(ME);
    await harness.navigateByUrl('/admin/users');
    await answerUsers();

    await harness.navigateByUrl('/admin/users?status=active&q=ivan');
    await settle();
    http.expectNone(USERS_URL);
  });

  it('leaves a page the user may no longer open when their permissions change', async () => {
    await open(ME);
    await harness.navigateByUrl('/admin/users');
    await answerUsers();
    expect(TestBed.inject(Router).url).toBe('/admin/users');

    // E.g. they removed their own administrator role.
    const reloaded = TestBed.inject(CurrentUser).reload();
    http.expectOne(ME_URL).flush(VIEWER);
    await reloaded;
    await harness.fixture.whenStable();
    await settle();

    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('stays on the page when the permissions still allow it', async () => {
    await open(ME);
    await harness.navigateByUrl('/admin/users');
    await answerUsers();

    const reloaded = TestBed.inject(CurrentUser).reload();
    http.expectOne(ME_URL).flush({ ...ME });
    await reloaded;
    await harness.fixture.whenStable();
    await answerUsers();

    expect(TestBed.inject(Router).url).toBe('/admin/users');
  });

  it('doesn’t read the users for those who may not view the administration', async () => {
    await open(VIEWER);
    await harness.navigateByUrl('/admin/tree');
    http.expectNone(USERS_URL);
  });

  it('shows the user at the top right, who signs out from there', async () => {
    const shell = await open(ME);
    const account = shell.querySelector<HTMLButtonElement>('.top-bar dulo-user-menu button')!;
    expect(account.getAttribute('aria-label')).toBe('Ada Lovelace, ada@example.com');
    expect(rail(shell).querySelector('dulo-user-menu')).toBeNull();

    account.click();
    await harness.fixture.whenStable();
    [...document.querySelectorAll<HTMLButtonElement>('[role=menu] button')]
      .find((button) => button.textContent?.trim() === 'Sign out')!
      .click();
    await harness.fixture.whenStable();

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(account.disabled).toBe(true);
  });

  it('asks before signing out with unsaved changes', async () => {
    const confirm = vi.spyOn(TestBed.inject(ConfirmDialog), 'confirm').mockResolvedValue(false);
    TestBed.runInInjectionContext(() => TestBed.inject(UnsavedChanges).track(signal(true)));
    const shell = await open(ME);
    const signOutItem = async () => {
      shell.querySelector<HTMLButtonElement>('.top-bar dulo-user-menu button')!.click();
      await harness.fixture.whenStable();
      [...document.querySelectorAll<HTMLButtonElement>('[role=menu] button')]
        .find((button) => button.textContent?.trim() === 'Sign out')!
        .click();
      await harness.fixture.whenStable();
    };

    await signOutItem();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(signOut).not.toHaveBeenCalled();

    confirm.mockResolvedValue(true);
    await signOutItem();
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('opens the navigation as a drawer, which closes when a link is followed', async () => {
    const shell = await open(ME);
    const menuButton = shell.querySelector<HTMLButtonElement>('.top-bar button')!;
    expect(menuButton.getAttribute('aria-label')).toBe('Open the menu');

    menuButton.click();
    await harness.fixture.whenStable();
    const drawer = document.querySelector<HTMLElement>('.dulo-drawer [role=dialog]')!;
    expect(drawer.getAttribute('aria-label')).toBe('Main');
    expect(menuButton.getAttribute('aria-expanded')).toBe('true');
    expect(links(drawer)).toEqual(['Home', 'People', 'Users', 'Tree settings', 'About']);

    drawer.querySelector<HTMLAnchorElement>('a[href="/admin/tree"]')!.click();
    await harness.fixture.whenStable();
    await answerUsers();

    expect(TestBed.inject(Router).url).toBe('/admin/tree');
    expect(document.querySelector('.dulo-drawer')).toBeNull();
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes the drawer with its close button', async () => {
    const shell = await open(ME);
    shell.querySelector<HTMLButtonElement>('.top-bar button')!.click();
    await harness.fixture.whenStable();

    document
      .querySelector<HTMLButtonElement>('.dulo-drawer button[aria-label="Close the menu"]')!
      .click();
    await harness.fixture.whenStable();

    expect(document.querySelector('.dulo-drawer')).toBeNull();
  });
});
