import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ME, VIEWER } from '../../../testing/me';
import { Me } from '../api/api';
import { CurrentUser } from './current-user';
import { permissionGuard } from './permission.guard';

@Component({ template: '' })
class Blank {}

describe('permissionGuard', () => {
  const load = vi.fn<() => Promise<Me | null>>();

  beforeEach(() => {
    load.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: CurrentUser, useValue: { load } },
        provideRouter([
          { path: '', pathMatch: 'full', component: Blank },
          {
            path: 'admin',
            canActivate: [permissionGuard('administration', 'view')],
            component: Blank,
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

  it('opens the page with the permission', async () => {
    load.mockResolvedValue(ME);

    expect(await open('/admin')).toBe('/admin');
  });

  it('leads home without it', async () => {
    load.mockResolvedValue(VIEWER);

    expect(await open('/admin')).toBe('/');
  });

  it('leads home when the user is unknown', async () => {
    load.mockResolvedValue(null);

    expect(await open('/admin')).toBe('/');
  });
});
