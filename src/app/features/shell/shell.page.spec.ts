import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideI18nTesting } from '../../../testing/i18n';
import { ME, VIEWER } from '../../../testing/me';
import { API_BASE_URL, Me } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { UnsavedChanges } from '../../core/unsaved/unsaved-changes';
import { ConfirmDialog } from '../../ui/dialog/confirm-dialog';
import { ShellPage } from './shell.page';

const ME_URL = 'http://api.test/api/v1/me';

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
              { path: 'admin/:page', component: Page },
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

  async function open(me: Me): Promise<HTMLElement> {
    await harness.navigateByUrl('/');
    http.expectOne(ME_URL).flush(me);
    await harness.fixture.whenStable();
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
    expect(links(rail(await open(VIEWER)))).toEqual(['Home']);
  });

  it('lists the administration pages for administrators', async () => {
    const shell = await open(ME);

    expect(rail(shell).querySelector('h2')?.textContent).toContain('Administration');
    expect(links(rail(shell))).toEqual(['Home', 'Users', 'Roles', 'Tree settings', 'About']);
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
    expect(links(drawer)).toEqual(['Home', 'Users', 'Roles', 'Tree settings', 'About']);

    drawer.querySelector<HTMLAnchorElement>('a[href="/admin/roles"]')!.click();
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/admin/roles');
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
