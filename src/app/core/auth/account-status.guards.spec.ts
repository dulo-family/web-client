import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { DISABLED_ME, ME, WAITING } from '../../../testing/me';
import { Me } from '../api/api';
import { activeAccountGuard, inactiveAccountGuard } from './account-status.guards';
import { AuthService } from './auth.service';
import { CurrentUser } from './current-user';

@Component({ template: '' })
class Blank {}

describe('account status guards', () => {
  const load = vi.fn<() => Promise<Me | null>>();
  const accessToken = vi.fn<() => Promise<string | null>>();

  beforeEach(() => {
    load.mockReset();
    accessToken.mockReset().mockResolvedValue('token');
    TestBed.configureTestingModule({
      providers: [
        { provide: CurrentUser, useValue: { load } },
        { provide: AuthService, useValue: { accessToken } },
        provideRouter([
          { path: 'account-status', canActivate: [inactiveAccountGuard], component: Blank },
          {
            path: '',
            canActivateChild: [activeAccountGuard],
            children: [
              { path: '', pathMatch: 'full', component: Blank },
              { path: 'admin/users', component: Blank },
            ],
          },
        ]),
      ],
    });
  });

  async function open(url: string): Promise<string> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return TestBed.inject(Router).url;
  }

  describe('activeAccountGuard', () => {
    it('opens the app for active accounts', async () => {
      load.mockResolvedValue(ME);

      expect(await open('/admin/users')).toBe('/admin/users');
    });

    it('leads accounts waiting for approval to the account status page, to come back', async () => {
      load.mockResolvedValue(WAITING);

      expect(await open('/admin/users')).toBe('/account-status?returnTo=%2Fadmin%2Fusers');
    });

    it('leads disabled accounts there too, without returnTo from home', async () => {
      load.mockResolvedValue(DISABLED_ME);

      expect(await open('/')).toBe('/account-status');
    });

    it('lets the page open while the user is unknown', async () => {
      load.mockResolvedValue(null);

      expect(await open('/')).toBe('/');
    });

    it('doesn’t ask about the user without a session', async () => {
      accessToken.mockResolvedValue(null);

      expect(await open('/')).toBe('/');
      expect(load).not.toHaveBeenCalled();
    });

    it('waits for the session being restored before it asks', async () => {
      let restored!: (token: string) => void;
      accessToken.mockReturnValue(new Promise((resolve) => (restored = resolve)));
      load.mockResolvedValue(WAITING);

      const url = open('/');
      await Promise.resolve();
      expect(load).not.toHaveBeenCalled();
      restored('token');

      expect(await url).toBe('/account-status');
    });
  });

  describe('inactiveAccountGuard', () => {
    it('opens the page for accounts waiting for approval', async () => {
      load.mockResolvedValue(WAITING);

      expect(await open('/account-status')).toBe('/account-status');
    });

    it('opens it while the user is unknown', async () => {
      load.mockResolvedValue(null);

      expect(await open('/account-status')).toBe('/account-status');
    });

    it('leads active users home', async () => {
      load.mockResolvedValue(ME);

      expect(await open('/account-status')).toBe('/');
    });

    it('leads them to returnTo', async () => {
      load.mockResolvedValue(ME);

      expect(await open('/account-status?returnTo=%2Fadmin%2Fusers')).toBe('/admin/users');
    });

    it('ignores a returnTo outside the app', async () => {
      load.mockResolvedValue(ME);

      expect(await open('/account-status?returnTo=%2F%2Fevil.test')).toBe('/');
    });
  });
});
