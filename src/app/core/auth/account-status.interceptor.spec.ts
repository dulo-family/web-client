import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { settle } from '../../../testing/http';
import { DISABLED_ME, ME, WAITING } from '../../../testing/me';
import { Me } from '../api/api';
import { accountStatusInterceptor } from './account-status.interceptor';
import { CurrentUser } from './current-user';

describe('accountStatusInterceptor', () => {
  const reload = vi.fn<() => Promise<Me | null>>();
  let loading = false;
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    reload.mockReset();
    loading = false;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([accountStatusInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: CurrentUser, useValue: { reload, loading: () => loading } },
      ],
    });
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/admin/tree');
    navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  function respond(status: number, body: string | object): Promise<unknown> {
    const response = firstValueFrom(TestBed.inject(HttpClient).get('/api/v1/tree'));
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/tree')
      .flush(body, { status, statusText: 'Status' });
    return response;
  }

  const navigatedTo = () =>
    TestBed.inject(Router).serializeUrl(navigate.mock.calls[0][0] as UrlTree);

  it('asks /me again on account-disabled and goes to the account status page', async () => {
    reload.mockResolvedValue(DISABLED_ME);

    await expect(
      respond(403, { type: 'urn:dulo:problem:account-disabled', status: 403 }),
    ).rejects.toMatchObject({ status: 403 });
    await settle();

    expect(reload).toHaveBeenCalledOnce();
    expect(navigatedTo()).toBe('/account-status?returnTo=%2Fadmin%2Ftree');
  });

  it('does the same on account-pending', async () => {
    reload.mockResolvedValue(WAITING);

    await expect(
      respond(403, { type: 'urn:dulo:problem:account-pending', status: 403 }),
    ).rejects.toMatchObject({ status: 403 });
    await settle();

    expect(navigatedTo()).toBe('/account-status?returnTo=%2Fadmin%2Ftree');
  });

  it('stays when /me says the account is active again', async () => {
    reload.mockResolvedValue(ME);

    await expect(
      respond(403, { type: 'urn:dulo:problem:account-disabled', status: 403 }),
    ).rejects.toMatchObject({ status: 403 });
    await settle();

    expect(navigate).not.toHaveBeenCalled();
  });

  it('stays on the account status page', async () => {
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/account-status');
    reload.mockResolvedValue(DISABLED_ME);

    await expect(
      respond(403, { type: 'urn:dulo:problem:account-disabled', status: 403 }),
    ).rejects.toMatchObject({ status: 403 });
    await settle();

    expect(navigate).not.toHaveBeenCalled();
  });

  it('doesn’t ask while /me is already being asked', async () => {
    loading = true;

    await expect(
      respond(403, { type: 'urn:dulo:problem:account-pending', status: 403 }),
    ).rejects.toMatchObject({ status: 403 });

    expect(reload).not.toHaveBeenCalled();
  });

  it('ignores other errors', async () => {
    await expect(
      respond(403, { type: 'urn:dulo:problem:forbidden', status: 403 }),
    ).rejects.toMatchObject({ status: 403 });

    expect(reload).not.toHaveBeenCalled();
  });
});
