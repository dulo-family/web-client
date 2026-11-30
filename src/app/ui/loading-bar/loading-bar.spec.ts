import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LoadingIndicator } from '../../core/loading/loading-indicator';
import { LOADING_FINISH_MS, LOADING_SHOW_DELAY_MS, LoadingBar } from './loading-bar';

describe('LoadingBar', () => {
  let fixture: ComponentFixture<LoadingBar>;
  let indicator: LoadingIndicator;
  let host: HTMLElement;

  const bar = () => host.querySelector<HTMLElement>('.bar')!;
  const state = () =>
    ['idle', 'waiting', 'running', 'finishing'].find((s) => bar().classList.contains(s));
  const progress = () => Number(bar().style.getPropertyValue('--progress'));
  /** Runs `change` and lets the bar react, as the app's change detection would at once. */
  const react = <T>(change: () => T): T => {
    const result = change();
    fixture.detectChanges();
    return result;
  };
  const begin = () => {
    const end = react(() => indicator.begin());
    return () => react(end);
  };
  const after = (ms: number) => react(() => vi.advanceTimersByTime(ms));

  beforeEach(() => {
    vi.useFakeTimers();
    fixture = TestBed.createComponent(LoadingBar);
    indicator = TestBed.inject(LoadingIndicator);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => vi.useRealTimers());

  it('is hidden from screen readers', () => {
    expect(host.getAttribute('aria-hidden')).toBe('true');
  });

  it('appears only when a wait lasts longer than the delay, heading for 90%', () => {
    begin();
    after(LOADING_SHOW_DELAY_MS - 1);
    expect(state()).toBe('waiting');

    after(1);
    expect(state()).toBe('running');
    expect(progress()).toBe(0.9);
  });

  it('never appears for a quick wait', () => {
    const end = begin();
    after(LOADING_SHOW_DELAY_MS - 1);

    end();
    after(LOADING_SHOW_DELAY_MS);

    expect(state()).toBe('idle');
    expect(progress()).toBe(0);
  });

  it('fills the whole width when the wait is over, then fades out and goes back to 0', () => {
    const end = begin();
    after(LOADING_SHOW_DELAY_MS);

    end();
    expect(state()).toBe('finishing');
    expect(progress()).toBe(1);

    after(LOADING_FINISH_MS);
    expect(state()).toBe('idle');
    expect(progress()).toBe(1);

    after(LOADING_FINISH_MS);
    expect(progress()).toBe(0);
  });

  it('starts again from the left when a new wait began while it filled up', () => {
    const end = begin();
    after(LOADING_SHOW_DELAY_MS);
    end();

    begin();
    expect(state()).toBe('finishing');

    after(LOADING_FINISH_MS * 2);
    expect(state()).toBe('waiting');
    expect(progress()).toBe(0);

    after(LOADING_SHOW_DELAY_MS);
    expect(state()).toBe('running');
  });

  it('stays out of sight while hidden, and appears afterwards if the wait goes on', () => {
    begin();
    after(LOADING_SHOW_DELAY_MS);
    const show = react(() => indicator.hide());
    expect(state()).toBe('idle');
    expect(progress()).toBe(0);

    after(LOADING_SHOW_DELAY_MS * 3);
    expect(state()).toBe('idle');

    react(show);
    after(LOADING_SHOW_DELAY_MS);
    expect(state()).toBe('running');
  });
});
