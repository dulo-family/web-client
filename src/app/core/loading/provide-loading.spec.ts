import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject, take } from 'rxjs';
import { LoadingIndicator } from './loading-indicator';
import { provideLoadingIndicator } from './provide-loading';

@Component({ template: '' })
class Page {}

describe('provideLoadingIndicator', () => {
  let router: Router;
  let indicator: LoadingIndicator;
  // The guard waits until a test lets it through, so the page change stays pending.
  let gate: Subject<boolean>;

  beforeEach(() => {
    gate = new Subject<boolean>();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'slow', component: Page, canActivate: [() => gate.pipe(take(1))] },
          {
            path: 'list',
            component: Page,
            runGuardsAndResolvers: 'always',
            canActivate: [() => gate.pipe(take(1))],
          },
          { path: 'blocked', component: Page, canActivate: [() => false] },
          { path: 'broken', loadComponent: () => Promise.reject(new Error('no chunk')) },
          { path: '**', component: Page },
        ]),
        provideLoadingIndicator(),
      ],
    });
    router = TestBed.inject(Router);
    indicator = TestBed.inject(LoadingIndicator);
  });

  it('is busy while a page change waits for its guards', async () => {
    const navigation = router.navigateByUrl('/slow');
    await vi.waitFor(() => expect(gate.observed).toBe(true));
    expect(indicator.busy()).toBe(true);

    gate.next(true);
    await navigation;

    expect(indicator.busy()).toBe(false);
  });

  it('doesn’t count a change of only the query, such as a list’s filters', async () => {
    const opened = router.navigateByUrl('/list');
    await vi.waitFor(() => expect(gate.observed).toBe(true));
    gate.next(true);
    await opened;

    const filtered = router.navigateByUrl('/list?status=active#top');
    await vi.waitFor(() => expect(gate.observed).toBe(true));
    expect(indicator.busy()).toBe(false);
    gate.next(true);
    await filtered;

    const elsewhere = router.navigateByUrl('/slow?status=active');
    await vi.waitFor(() => expect(gate.observed).toBe(true));
    expect(indicator.busy()).toBe(true);
    gate.next(true);
    await elsewhere;
  });

  it('stops when a guard cancels the page change', async () => {
    await router.navigateByUrl('/blocked');

    expect(indicator.busy()).toBe(false);
  });

  it('stops when the page change fails', async () => {
    await router.navigateByUrl('/broken').catch(() => undefined);

    expect(indicator.busy()).toBe(false);
  });

  it('stops when a newer page change replaces a pending one', async () => {
    const first = router.navigateByUrl('/slow');
    await vi.waitFor(() => expect(indicator.busy()).toBe(true));

    await router.navigateByUrl('/elsewhere');
    await first;

    expect(indicator.busy()).toBe(false);
  });

  it('keeps the bar out of sight until the first page has opened', async () => {
    expect(indicator.hidden()).toBe(true);

    await router.navigateByUrl('/somewhere');

    expect(indicator.hidden()).toBe(false);
  });

  it("waits for the page a guard's redirect leads to", async () => {
    TestBed.resetTestingModule();
    let redirected = false;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'start',
            component: Page,
            canActivate: [() => TestBed.inject(Router).createUrlTree(['/target'])],
          },
          {
            path: 'target',
            component: Page,
            canActivate: [
              () => {
                redirected = true;
                return gate.pipe(take(1));
              },
            ],
          },
        ]),
        provideLoadingIndicator(),
      ],
    });
    router = TestBed.inject(Router);
    indicator = TestBed.inject(LoadingIndicator);

    const navigation = router.navigateByUrl('/start');
    await vi.waitFor(() => expect(redirected && gate.observed).toBe(true));
    expect(indicator.hidden()).toBe(true);

    gate.next(true);
    await navigation;
    await vi.waitFor(() => expect(indicator.hidden()).toBe(false));
  });
});
