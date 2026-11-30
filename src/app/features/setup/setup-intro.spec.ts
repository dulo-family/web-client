import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { LoadingIndicator } from '../../core/loading/loading-indicator';
import { SETUP_INTRO_MS, SetupIntro } from './setup-intro';

describe('SetupIntro', () => {
  let navigated: boolean;

  function reducedMotion(matches: boolean): void {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches } as MediaQueryList);
  }

  function create(): HTMLElement {
    TestBed.inject(Router).navigated = navigated;
    const fixture = TestBed.createComponent(SetupIntro);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    navigated = false;
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    // jsdom has no matchMedia; give it one that tests can stub.
    window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
    reducedMotion(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('plays when the setup is the first page the app opens', () => {
    const host = create();

    expect(host.querySelector('.intro dulo-logo')).not.toBeNull();
  });

  it('keeps the loading bar out of sight while it plays', () => {
    const host = create();
    const indicator = TestBed.inject(LoadingIndicator);
    expect(indicator.hidden()).toBe(true);

    host.querySelector('.intro')!.dispatchEvent(new Event('animationend'));

    expect(indicator.hidden()).toBe(false);
  });

  it("doesn't hide the loading bar when it doesn't play", () => {
    navigated = true;
    create();

    expect(TestBed.inject(LoadingIndicator).hidden()).toBe(false);
  });

  it('plays again on the next page load', () => {
    create();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });

    expect(create().querySelector('.intro')).not.toBeNull();
  });

  it("doesn't play when the app arrives at the setup later, as after the sign-in redirect", () => {
    navigated = true;

    expect(create().querySelector('.intro')).toBeNull();
  });

  it('is gone when its fade ends', () => {
    const host = create();
    const intro = host.querySelector('.intro')!;

    intro.querySelector('dulo-logo')!.dispatchEvent(new Event('animationend', { bubbles: true }));
    TestBed.tick();
    expect(host.querySelector('.intro')).not.toBeNull();

    intro.dispatchEvent(new Event('animationend'));
    TestBed.tick();
    expect(host.querySelector('.intro')).toBeNull();
  });

  it('is gone after its length if animationend never fires', () => {
    const host = create();

    vi.advanceTimersByTime(SETUP_INTRO_MS + 200);
    TestBed.tick();

    expect(host.querySelector('.intro')).toBeNull();
  });

  it("doesn't play with reduced motion", () => {
    reducedMotion(true);

    expect(create().querySelector('.intro')).toBeNull();
  });
});
