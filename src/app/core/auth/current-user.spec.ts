import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { settle } from '../../../testing/http';
import { ME, VIEWER } from '../../../testing/me';
import { API_BASE_URL } from '../api/api';
import { AuthService } from './auth.service';
import { CurrentUser, canAccess } from './current-user';

const ME_URL = 'http://api.test/api/v1/me';

describe('canAccess', () => {
  it('follows the permissions of active users', () => {
    expect(canAccess(ME, 'people', 'edit')).toBe(true);
    expect(canAccess(ME, 'people', 'delete')).toBe(false);
    expect(canAccess(ME, 'places', 'view')).toBe(false);
    expect(canAccess(null, 'people', 'view')).toBe(false);
  });

  it('allows nothing to accounts that aren’t active', () => {
    expect(canAccess({ ...ME, status: 'disabled' }, 'people', 'view')).toBe(false);
  });
});

describe('CurrentUser', () => {
  const userId = signal<string | null>('u1');
  let http: HttpTestingController;
  let user: CurrentUser;

  beforeEach(() => {
    userId.set('u1');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        { provide: AuthService, useValue: { userId } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    user = TestBed.inject(CurrentUser);
  });

  afterEach(() => http.verify());

  it('asks once, shares the answer and knows what the user may do', async () => {
    const first = user.load();
    const second = user.load();
    expect(user.loading()).toBe(true);
    http.expectOne(ME_URL).flush(ME);

    expect(await first).toEqual(ME);
    expect(await second).toEqual(ME);
    expect(await user.load()).toEqual(ME);
    expect(user.loading()).toBe(false);
    expect(user.name()).toBe('Ada Lovelace');
    expect(user.can('administration', 'view')).toBe(true);
    expect(user.can('administration', 'edit')).toBe(false);
  });

  it('asks again for another sign-in, and forgets the user after a sign-out', async () => {
    const first = user.load();
    http.expectOne(ME_URL).flush(ME);
    await first;

    userId.set('u2');
    expect(user.me()).toBeNull();
    const second = user.load();
    http.expectOne(ME_URL).flush(VIEWER);
    expect(await second).toEqual(VIEWER);
    expect(user.can('administration', 'view')).toBe(false);

    userId.set(null);
    expect(user.me()).toBeNull();
    expect(await user.load()).toBeNull();
  });

  it('reloads on request', async () => {
    const first = user.load();
    http.expectOne(ME_URL).flush({ ...ME, status: 'pending', permissions: [] });
    await first;
    expect(user.can('people', 'view')).toBe(false);

    const reload = user.reload();
    http.expectOne(ME_URL).flush(ME);
    await reload;

    expect(user.me()?.status).toBe('active');
  });

  it('answers null when the server can’t be asked, and tries again next time', async () => {
    const first = user.load();
    http.expectOne(ME_URL).error(new ProgressEvent('error'));

    expect(await first).toBeNull();
    expect(user.error()).not.toBeNull();
    expect(user.loading()).toBe(false);

    const second = user.load();
    await settle();
    http.expectOne(ME_URL).flush(ME);
    expect(await second).toEqual(ME);
    expect(user.error()).toBeNull();
  });
});
