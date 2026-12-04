import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { settle } from '../../../../testing/http';
import { ROOT, USERS, countsOf, usersPage } from '../../../../testing/users';
import { API_BASE_URL } from '../../../core/api/api';
import { AuthService } from '../../../core/auth/auth.service';
import { UserTotals } from './user-totals';

const COUNTS_URL = 'http://api.test/api/v1/admin/users?limit=1';

describe('UserTotals', () => {
  const userId = signal<string | null>('root');
  let http: HttpTestingController;
  let totals: UserTotals;

  beforeEach(() => {
    userId.set('root');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        { provide: AuthService, useValue: { userId } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    totals = TestBed.inject(UserTotals);
  });

  afterEach(() => http.verify());

  it('reads the unfiltered counts once for loads that overlap, and counts those waiting', async () => {
    const first = totals.load();
    const second = totals.load();
    expect(totals.loading()).toBe(true);

    http.expectOne(COUNTS_URL).flush(usersPage([ROOT], { counts: countsOf(USERS) }));
    await Promise.all([first, second]);

    expect(totals.loading()).toBe(false);
    expect(totals.counts()).toEqual({ pending: 2, active: 3, disabled: 1 });
    expect(totals.waiting()).toBe(2);
  });

  it('reads them again on the next load, and keeps them when that fails', async () => {
    const loaded = totals.load();
    http.expectOne(COUNTS_URL).flush(usersPage(USERS));
    await loaded;

    const again = totals.load();
    http.expectOne(COUNTS_URL).error(new ProgressEvent('error'));
    await again;

    expect(totals.waiting()).toBe(2);
    expect(totals.error()).toBeTruthy();
  });

  it('reads them again after a change, also when a read is on its way', async () => {
    const loading = totals.load();
    const refreshed = totals.refresh();

    http.expectOne(COUNTS_URL).flush(usersPage(USERS));
    await loading;
    await settle();
    http.expectOne(COUNTS_URL).flush(usersPage([ROOT]));
    await refreshed;

    expect(totals.waiting()).toBe(0);
  });

  it('belongs to the sign-in that read it', async () => {
    const loaded = totals.load();
    http.expectOne(COUNTS_URL).flush(usersPage(USERS));
    await loaded;

    userId.set('someone-else');
    expect(totals.counts()).toBeNull();
    expect(totals.waiting()).toBe(0);

    userId.set(null);
    await totals.load();
    http.expectNone(COUNTS_URL);
  });
});
