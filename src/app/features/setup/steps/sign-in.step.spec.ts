import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideI18nTesting } from '../../../../testing/i18n';
import { DEFAULTS } from '../../../../testing/setup';
import { API_BASE_URL } from '../../../core/api/api';
import { AuthService } from '../../../core/auth/auth.service';
import { SetupStore } from '../setup.store';
import { SignInStep } from './sign-in.step';

describe('SignInStep', () => {
  const signedIn = signal(false);
  const signIn = vi.fn();
  let http: HttpTestingController;

  beforeEach(() => {
    signedIn.set(false);
    signIn.mockReset().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        { provide: AuthService, useValue: { signedIn, signIn, userId: signal(null) } },
      ],
    });
    TestBed.inject(SetupStore).acceptToken('secret', DEFAULTS);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("offers the setup's identity providers without asking the server for them", async () => {
    const fixture = TestBed.createComponent(SignInStep);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const button = [...element.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Mock provider'),
    )!;

    button.click();

    expect(signIn).toHaveBeenCalledWith('mock', '/setup/sign-in');
  });
});
