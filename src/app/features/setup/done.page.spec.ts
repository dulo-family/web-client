import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideI18nTesting } from '../../../testing/i18n';
import { ME } from '../../../testing/me';
import { API_BASE_URL } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { CurrentUser } from '../../core/auth/current-user';
import { SetupDonePage } from './done.page';
import { SetupStore } from './setup.store';

describe('SetupDonePage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        { provide: AuthService, useValue: { userId: signal(ME.id), signOut: vi.fn() } },
      ],
    });
  });

  it('shows the account from /me, as the setup has cleared its own', async () => {
    const store = TestBed.inject(SetupStore);
    store.rememberAccount(ME);
    store.finish('Lovelace family');
    expect(store.account()).toBeNull();

    const fixture = TestBed.createComponent(SetupDonePage);
    await fixture.whenStable();
    TestBed.inject(HttpTestingController).expectOne('http://api.test/api/v1/me').flush(ME);
    await TestBed.inject(CurrentUser).load();
    await fixture.whenStable();

    const account = (fixture.nativeElement as HTMLElement).querySelector('dulo-user-menu button')!;
    expect(account.getAttribute('aria-label')).toBe('Ada Lovelace, ada@example.com');
  });
});
