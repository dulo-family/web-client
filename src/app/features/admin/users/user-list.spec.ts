import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DISABLED, PENDING, ROOT, USERS, usersPage } from '../../../../testing/users';
import { API_BASE_URL } from '../../../core/api/api';
import { AuthService } from '../../../core/auth/auth.service';
import { UserList } from './user-list';

const USERS_URL = 'http://api.test/api/v1/admin/users?limit=200';

describe('UserList', () => {
  const userId = signal<string | null>('root');
  let http: HttpTestingController;
  let list: UserList;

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
    list = TestBed.inject(UserList);
  });

  afterEach(() => http.verify());

  it('reads the users once for loads that overlap, and counts those waiting', async () => {
    const first = list.load();
    const second = list.load();
    expect(list.loading()).toBe(true);

    http.expectOne(USERS_URL).flush(usersPage(USERS));
    await Promise.all([first, second]);

    expect(list.loading()).toBe(false);
    expect(list.users()).toEqual(USERS);
    expect(list.waiting()).toBe(2);
  });

  it('reads them again on the next load, and keeps them when that fails', async () => {
    const loaded = list.load();
    http.expectOne(USERS_URL).flush(usersPage(USERS));
    await loaded;

    const again = list.load();
    http.expectOne(USERS_URL).error(new ProgressEvent('error'));
    await again;

    expect(list.users()).toEqual(USERS);
    expect(list.error()).toBeTruthy();
  });

  it('takes in a changed user', async () => {
    const loaded = list.load();
    http.expectOne(USERS_URL).flush(usersPage(USERS));
    await loaded;

    list.replace({ ...PENDING, status: 'active', version: 5 });

    expect(list.waiting()).toBe(1);
    expect(list.users()?.find((user) => user.id === PENDING.id)?.version).toBe(5);
  });

  it('belongs to the sign-in that read it', async () => {
    const loaded = list.load();
    http.expectOne(USERS_URL).flush(usersPage([ROOT, DISABLED]));
    await loaded;

    userId.set('someone-else');
    expect(list.users()).toBeNull();
    expect(list.waiting()).toBe(0);

    userId.set(null);
    await list.load();
    http.expectNone(USERS_URL);
  });
});
