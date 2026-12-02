import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { settle } from '../../../testing/http';
import { provideI18nTesting } from '../../../testing/i18n';
import { DISABLED_ME, ME, WAITING } from '../../../testing/me';
import { API_BASE_URL, Me } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { CurrentUser } from '../../core/auth/current-user';
import { AccountStatusPage } from './account-status.page';

const ME_URL = 'http://api.test/api/v1/me';

@Component({ template: '<p>page</p>' })
class Page {}

describe('AccountStatusPage', () => {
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
        { provide: AuthService, useValue: { userId: signal('u3'), signOut } },
        provideRouter([
          { path: 'account-status', component: AccountStatusPage },
          { path: '**', component: Page },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  /** Opens the page as its guard does: with the current user known. */
  async function open(me: Me, url = '/account-status'): Promise<HTMLElement> {
    const loaded = TestBed.inject(CurrentUser).load();
    http.expectOne(ME_URL).flush(me);
    await loaded;
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    return harness.fixture.nativeElement as HTMLElement;
  }

  function button(page: HTMLElement, text: string): HTMLButtonElement {
    const found = [...page.querySelectorAll<HTMLButtonElement>('main button')].find((element) =>
      element.textContent?.includes(text),
    );
    if (!found) {
      throw new Error(`No button "${text}"`);
    }
    return found;
  }

  async function checkAgain(page: HTMLElement, answer: Me | 'network'): Promise<void> {
    button(page, 'Check again').click();
    const request = http.expectOne(ME_URL);
    if (answer === 'network') {
      request.error(new ProgressEvent('error'));
    } else {
      request.flush(answer);
    }
    await settle();
    await harness.fixture.whenStable();
  }

  it('says that the account waits for approval, and who is signed in', async () => {
    const page = await open(WAITING);

    expect(page.querySelector('h1')?.textContent).toContain('Waiting for approval');
    expect(page.textContent).toContain('Signed in as Cleo');
    expect(page.textContent).toContain('cleo@example.com');
    expect(page.textContent).toContain('has to approve your account');
  });

  it('says that the account is disabled', async () => {
    const page = await open(DISABLED_ME);

    expect(page.querySelector('h1')?.textContent).toContain('Your account is disabled');
    expect(page.textContent).toContain('ask them to reactivate it');
  });

  it('shows the email once when it is the name', async () => {
    const page = await open({ ...WAITING, displayName: null });

    const account = page.querySelector('.account')?.textContent ?? '';
    expect(account.split('cleo@example.com')).toHaveLength(2);
  });

  it('says when the account is still waiting after a check', async () => {
    const page = await open(WAITING);

    await checkAgain(page, WAITING);

    expect(page.querySelector('[role=status]')?.textContent).toContain('Not approved yet');
    expect(TestBed.inject(Router).url).toBe('/account-status');
  });

  it('shows the new status when it changed', async () => {
    const page = await open(WAITING);

    await checkAgain(page, DISABLED_ME);

    expect(page.querySelector('h1')?.textContent).toContain('Your account is disabled');
    expect(page.querySelector('[role=status]')).toBeNull();
  });

  it('goes home once the account is approved', async () => {
    const page = await open(WAITING);

    await checkAgain(page, ME);

    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('goes back to returnTo once the account is approved', async () => {
    const page = await open(WAITING, '/account-status?returnTo=%2Fadmin%2Fusers');

    await checkAgain(page, ME);

    expect(TestBed.inject(Router).url).toBe('/admin/users');
  });

  it('says when the server can’t be asked, and keeps the account', async () => {
    const page = await open(WAITING);

    await checkAgain(page, 'network');

    expect(page.querySelector('[role=alert]')?.textContent).toContain(
      'Can’t reach the Dulo server',
    );
    expect(page.querySelector('h1')?.textContent).toContain('Waiting for approval');
  });

  it('signs out', async () => {
    const page = await open(WAITING);

    button(page, 'Sign out').click();
    await harness.fixture.whenStable();

    expect(signOut).toHaveBeenCalledOnce();
  });
});
