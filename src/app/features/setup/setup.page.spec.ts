import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideI18nTesting } from '../../../testing/i18n';
import { ME } from '../../../testing/me';
import { AuthService } from '../../core/auth/auth.service';
import { SETUP_STEPS, SetupStore } from './setup.store';
import { SetupPage } from './setup.page';

@Component({ template: '' })
class Step {}

describe('SetupPage', () => {
  const userId = signal<string | null>(null);
  const signOutInPlace = vi.fn(async () => userId.set(null));
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    sessionStorage.clear();
    userId.set(null);
    signOutInPlace.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideI18nTesting(),
        {
          provide: AuthService,
          useValue: { userId, signedIn: () => userId() !== null, signOutInPlace },
        },
        provideRouter([
          { path: '', component: Step },
          { path: 'setup', component: SetupPage, children: [{ path: ':step', component: Step }] },
        ]),
      ],
    });
    harness = await RouterTestingHarness.create('/');
  });

  afterEach(() => document.querySelector('.cdk-overlay-container')?.replaceChildren());

  const account = () =>
    harness.fixture.nativeElement.querySelector(
      'dulo-app-bar dulo-user-menu button',
    ) as HTMLButtonElement;

  it('shows nobody signed in before the sign-in', async () => {
    await harness.navigateByUrl('/setup/welcome');

    expect(account().getAttribute('aria-label')).toBe('Not signed in');
  });

  it('shows the signed-in account, whose sign-out goes back to the sign-in step', async () => {
    userId.set(ME.id);
    TestBed.inject(SetupStore).rememberAccount(ME);
    const last = SETUP_STEPS[SETUP_STEPS.length - 1];
    await harness.navigateByUrl(`/setup/${last}`);
    expect(account().getAttribute('aria-label')).toBe('Ada Lovelace, ada@example.com');

    account().click();
    await harness.fixture.whenStable();
    [...document.querySelectorAll<HTMLButtonElement>('[role=menu] button')]
      .find((button) => button.textContent?.trim() === 'Sign out')!
      .click();
    await harness.fixture.whenStable();

    expect(signOutInPlace).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(Router).url).toBe('/setup/sign-in');
    expect(account().getAttribute('aria-label')).toBe('Not signed in');
  });
});
