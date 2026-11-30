import { TestBed } from '@angular/core/testing';
import { LoadingIndicator } from './loading-indicator';

describe('LoadingIndicator', () => {
  let indicator: LoadingIndicator;

  beforeEach(() => {
    indicator = TestBed.inject(LoadingIndicator);
  });

  it('is busy until the last pending task has ended', () => {
    expect(indicator.busy()).toBe(false);

    const first = indicator.begin();
    const second = indicator.begin();
    expect(indicator.busy()).toBe(true);

    first();
    expect(indicator.busy()).toBe(true);

    second();
    expect(indicator.busy()).toBe(false);
  });

  it('counts each task once, however often it ends', () => {
    const first = indicator.begin();
    const second = indicator.begin();

    first();
    first();

    expect(indicator.busy()).toBe(true);
    second();
    expect(indicator.busy()).toBe(false);
  });

  it('is hidden until everything that hides it lets go, still counting meanwhile', () => {
    const first = indicator.hide();
    const second = indicator.hide();
    const end = indicator.begin();
    expect(indicator.hidden()).toBe(true);
    expect(indicator.busy()).toBe(true);

    first();
    first();
    expect(indicator.hidden()).toBe(true);

    second();
    expect(indicator.hidden()).toBe(false);
    end();
    expect(indicator.busy()).toBe(false);
  });
});
