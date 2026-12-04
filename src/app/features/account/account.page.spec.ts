import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { settle } from '../../../testing/http';
import { provideI18nTesting } from '../../../testing/i18n';
import { ME, VIEWER } from '../../../testing/me';
import { PROVIDERS, ROOT_ME } from '../../../testing/users';
import { API_BASE_URL, Me } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { CurrentUser } from '../../core/auth/current-user';
import { AccountPage } from './account.page';

const API = 'http://api.test/api/v1';

describe('AccountPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<AccountPage>;

  /** Opens the page with `known` as the shell knows it; the page then asks `/me` again. */
  async function create(known: Me | 'failed'): Promise<HTMLElement> {
    const id = known === 'failed' ? ME.id : known.id;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        { provide: AuthService, useValue: { userId: signal(id) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const loaded = TestBed.inject(CurrentUser).load();
    const request = http.expectOne(`${API}/me`);
    if (known === 'failed') {
      request.error(new ProgressEvent('error'));
    } else {
      request.flush(known);
    }
    await loaded;
    fixture = TestBed.createComponent(AccountPage);
    TestBed.tick();
    http.expectOne(`${API}/identity-providers`).flush(PROVIDERS);
    return page();
  }

  /** Opens the page and answers `/me` again with `fresh`. */
  async function open(known: Me, fresh: Me = known): Promise<HTMLElement> {
    await create(known);
    await answerMe(fresh);
    return page();
  }

  async function answerMe(me: Me): Promise<void> {
    http.expectOne(`${API}/me`).flush(me);
    await settle();
  }

  async function page(): Promise<HTMLElement> {
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => http.verify());

  const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();
  const rows = (page: HTMLElement) =>
    Object.fromEntries(
      [...page.querySelectorAll('.row')].map((row) => [
        text(row.querySelector('dt')),
        text(row.querySelector('dd')),
      ]),
    );
  const abilities = (page: HTMLElement) =>
    [...page.querySelectorAll('.abilities li')].map((item) => text(item));
  const source = (page: HTMLElement) => text(page.querySelector('.level + .hint'));

  it('shows what is known at once, blurred, and the fresh answer when it comes', async () => {
    const page = await create({ ...ME, manualRoles: [], roles: ['viewer'] });

    expect(text(page.querySelector('h1'))).toBe('Ada Lovelace');
    expect(page.querySelector('.content')?.getAttribute('aria-busy')).toBe('true');
    expect(text(page.querySelector('.level-name'))).toBe('Viewer');

    await answerMe(ME);
    await fixture.whenStable();
    expect(page.querySelector('.content')?.hasAttribute('aria-busy')).toBe(false);
    expect(rows(page)).toEqual({
      Email: 'ada@example.com',
      'You sign in with': 'PocketID',
      'First sign-in': expect.stringMatching(/^Oct 12, 2026/),
      'Last sign-in': expect.stringMatching(/^Nov 30, 2026/),
    });
    expect(text(page.querySelector('.section .hint'))).toContain(
      'Your name and email come from your identity provider',
    );
  });

  it('shows the level with all it allows, assigned by an administrator', async () => {
    const page = await open(ME);

    expect(text(page.querySelector('.level-name'))).toBe('Editor');
    expect(abilities(page)).toEqual([
      'Sees the family tree',
      'Adds and changes records',
      'Deletes records, sees the change history',
    ]);
    expect(source(page)).toBe('An administrator gave you this level.');
  });

  it('says when the identity provider gives the level, also if assigned by hand too', async () => {
    let page = await open(VIEWER);
    expect(text(page.querySelector('.level-name'))).toBe('Viewer');
    expect(source(page)).toBe('Your identity provider gives you this level at every sign-in.');

    TestBed.resetTestingModule();
    page = await open({ ...ME, claimRoles: ['editor'], manualRoles: ['editor', 'viewer'] });
    expect(text(page.querySelector('.level-name'))).toBe('Editor');
    expect(source(page)).toBe('Your identity provider gives you this level at every sign-in.');
  });

  it('says when nobody has given the user access', async () => {
    const page = await open({ ...VIEWER, claimRoles: [], roles: [], permissions: [] });

    expect(text(page.querySelector('.level-name'))).toBe('No access');
    expect(abilities(page)).toEqual(['Can sign in, but can’t see the family tree']);
    expect(source(page)).toBe('Nobody has given you access yet. An administrator can.');
  });

  it('gives root the owner’s note instead of the source', async () => {
    const page = await open(ROOT_ME);

    expect(text(page.querySelector('.level-name'))).toBe('Administrator');
    expect(source(page)).toBe('As the owner, you may do everything, regardless of your level.');
  });

  it('leaves out the first sign-in when it isn’t known, and the email when there is none', async () => {
    const page = await open({ ...VIEWER, firstSignIn: null });

    expect(Object.keys(rows(page))).toEqual(['You sign in with', 'Last sign-in']);
  });

  it('links administrators to their page in the administration', async () => {
    let page = await open(ME);
    const link = page.querySelector<HTMLAnchorElement>('.actions a');
    expect(text(link)).toBe('Manage in Administration');
    expect(link?.getAttribute('href')).toBe('/admin/users/u1');

    TestBed.resetTestingModule();
    page = await open(VIEWER);
    expect(page.querySelector('.actions a')).toBeNull();
  });

  it('says why when the user can’t be read, and tries again', async () => {
    await create('failed');
    http.expectOne(`${API}/me`).error(new ProgressEvent('error'));
    await settle();
    const shown = await page();
    expect(shown.querySelector('dulo-problem-alert')).not.toBeNull();
    expect(shown.querySelector('.content')).toBeNull();

    [...shown.querySelectorAll('button')].find((button) => text(button) === 'Try again')!.click();
    await answerMe(ME);
    await fixture.whenStable();
    expect(shown.querySelector('dulo-problem-alert')).toBeNull();
    expect(text(shown.querySelector('h1'))).toBe('Ada Lovelace');
  });
});
