import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideI18nTesting } from '../../../testing/i18n';
import { API_BASE_URL } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { SERVER_RETRY_DELAY, SignInPage } from './sign-in.page';

const PROVIDERS_URL = 'http://api.test/api/v1/identity-providers';
const PROVIDERS = [{ id: 'mock', displayName: 'Mock provider', type: 'oidc', signInPath: '/y' }];

@Component({ template: '<p>tree settings</p>' })
class TreePage {}

describe('SignInPage', () => {
  let signIn: ReturnType<typeof vi.fn>;
  const signedIn = signal(false);
  let storedRefreshToken = false;

  beforeEach(() => {
    signIn = vi.fn().mockResolvedValue(undefined);
    signedIn.set(false);
    storedRefreshToken = false;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([
          { path: 'sign-in', component: SignInPage },
          { path: 'admin/tree', component: TreePage },
        ]),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        { provide: SERVER_RETRY_DELAY, useValue: 10 },
        {
          provide: AuthService,
          useValue: {
            signIn,
            signedIn,
            hasRefreshToken: () => storedRefreshToken,
            takeReturnAfterSignOut: () => null,
          },
        },
      ],
    });
  });

  async function open(
    url: string,
  ): Promise<{ harness: RouterTestingHarness; element: HTMLElement }> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, SignInPage);
    return { harness, element: harness.routeNativeElement! };
  }

  it('shows one button per provider, which starts the sign-in with it', async () => {
    const { harness, element } = await open('/sign-in?returnTo=%2Fpeople');
    TestBed.inject(HttpTestingController)
      .expectOne(PROVIDERS_URL)
      .flush([
        { id: 'google', displayName: 'Google', type: 'google', signInPath: '/x' },
        { id: 'mock', displayName: 'Mock provider', type: 'oidc', signInPath: '/y' },
      ]);
    await harness.fixture.whenStable();

    const buttons = [...element.querySelectorAll<HTMLButtonElement>('main button')];
    expect(buttons.map((button) => button.textContent?.trim())).toEqual([
      'Continue with Google',
      'Continue with Mock provider',
    ]);

    buttons[1].click();
    await harness.fixture.whenStable();

    expect(signIn).toHaveBeenCalledWith('mock', '/people');
    expect(buttons.every((button) => button.disabled)).toBe(true);
  });

  it('says that the sign-in failed', async () => {
    const { harness, element } = await open('/sign-in?error=sign-in-failed');
    TestBed.inject(HttpTestingController).expectOne(PROVIDERS_URL).flush([]);
    await harness.fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('didn’t work');
    expect(element.textContent).toContain('no sign-in options');
  });

  it('shows a translated error when the server can’t be reached', async () => {
    const { harness, element } = await open('/sign-in');
    TestBed.inject(HttpTestingController)
      .expectOne(PROVIDERS_URL)
      .error(new ProgressEvent('error'));
    await harness.fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Can’t reach');
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Trying to connect…');
  });

  /** Lets the page's retry timer run out (not whenStable(): it would wait for the request). */
  async function waitForRetry(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 30));
    TestBed.tick();
  }

  it('asks again by itself while the server is starting', async () => {
    const { harness, element } = await open('/sign-in');
    const http = TestBed.inject(HttpTestingController);
    http
      .expectOne(PROVIDERS_URL)
      .flush('<html>502 Bad Gateway</html>', { status: 502, statusText: '' });
    await harness.fixture.whenStable();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'isn’t available right now',
    );
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Trying to connect…');
    // It tries again by itself, so there's no button for it.
    expect(element.querySelector('main button')).toBeNull();

    await waitForRetry();
    // The message stays while it asks again.
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    http.expectOne(PROVIDERS_URL).flush(PROVIDERS);
    await harness.fixture.whenStable();

    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(element.querySelector('main button')?.textContent).toContain('Continue with Mock');
  });

  it('offers Try again instead when the server answered', async () => {
    const { harness } = await open('/sign-in');
    const http = TestBed.inject(HttpTestingController);
    http
      .expectOne(PROVIDERS_URL)
      .flush('<html>error</html>', { status: 500, statusText: 'Server Error' });
    await harness.fixture.whenStable();
    await waitForRetry();

    http.expectNone(PROVIDERS_URL);
    const retry = harness.routeNativeElement!.querySelector<HTMLButtonElement>('main button')!;
    expect(retry.textContent).toContain('Try again');
    retry.click();
    TestBed.tick();
    http.expectOne(PROVIDERS_URL).flush(PROVIDERS);
  });

  it('goes back when a stored session that couldn’t be checked turns out to be valid', async () => {
    storedRefreshToken = true;
    const { harness } = await open('/sign-in?returnTo=%2Fadmin%2Ftree');

    // The interceptor refreshed the session before asking for the providers.
    signedIn.set(true);
    TestBed.inject(HttpTestingController).expectOne(PROVIDERS_URL).flush(PROVIDERS);
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/admin/tree');
  });

  it('stays without a stored session', async () => {
    const { harness } = await open('/sign-in?returnTo=%2Fadmin%2Ftree');

    signedIn.set(true);
    TestBed.inject(HttpTestingController).expectOne(PROVIDERS_URL).flush(PROVIDERS);
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/sign-in?returnTo=%2Fadmin%2Ftree');
  });
});
