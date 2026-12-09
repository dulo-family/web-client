import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideI18nTesting } from '../../../testing/i18n';
import { FormActions } from './form-actions';

@Component({
  imports: [FormActions],
  template: `
    <form>
      <dulo-form-actions [error]="error()" (reload)="reloads = reloads + 1">
        <button type="submit">Save</button>
      </dulo-form-actions>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly error = signal<unknown>(null);
  reloads = 0;
}

/** Stands in for the browser's ResizeObserver, so tests can say when the page's size changes. */
class FakeResizeObserver {
  static last: FakeResizeObserver | null = null;
  observed: Element | null = null;
  disconnected = false;

  constructor(readonly callback: () => void) {
    FakeResizeObserver.last = this;
  }

  observe(target: Element): void {
    this.observed = target;
  }

  disconnect(): void {
    this.disconnected = true;
  }
}

describe('FormActions', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(760);
    TestBed.configureTestingModule({ providers: [provideI18nTesting()] });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** Puts the bar's bottom edge at the given distance from the top of the window. */
  function placeBar(bar: Element, bottom: number): void {
    vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ bottom } as DOMRect);
  }

  async function create() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const bar = (fixture.nativeElement as HTMLElement).querySelector('dulo-form-actions')!;
    return { fixture, bar };
  }

  it('holds the buttons, and a failed save above them, with Reload on 412', async () => {
    const { fixture, bar } = await create();
    expect(bar.querySelector('dulo-problem-alert')).toBeNull();
    expect(bar.querySelector('.buttons button')?.textContent).toBe('Save');

    fixture.componentInstance.error.set(
      new HttpErrorResponse({
        status: 412,
        error: { type: 'urn:dulo:problem:concurrent-modification', status: 412 },
      }),
    );
    await fixture.whenStable();
    bar.querySelector<HTMLButtonElement>('dulo-problem-alert button')!.click();

    expect(bar.firstElementChild?.tagName).toBe('DULO-PROBLEM-ALERT');
    expect(fixture.componentInstance.reloads).toBe(1);
  });

  it('is marked stuck while it lies past the bottom of the window, asked again on every change', async () => {
    const { fixture, bar } = await create();
    const resizes = FakeResizeObserver.last!;
    expect(resizes.observed).toBe(document.body);
    expect(bar.classList).not.toContain('is-stuck');

    // The form's data arrives and it grows past the window: the bar sticks, 1px past its edge.
    placeBar(bar, 761);
    resizes.callback();
    await fixture.whenStable();
    expect(bar.classList).toContain('is-stuck');

    // Scrolled to: at rest in its place, inside the window.
    placeBar(bar, 560);
    document.dispatchEvent(new Event('scroll'));
    await fixture.whenStable();
    expect(bar.classList).not.toContain('is-stuck');

    // The window gets shorter: it sticks again.
    placeBar(bar, 501);
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(500);
    window.dispatchEvent(new Event('resize'));
    await fixture.whenStable();
    expect(bar.classList).toContain('is-stuck');

    fixture.destroy();
    expect(resizes.disconnected).toBe(true);
  });

  it('is marked stuck from the start when the form is already longer than the window', async () => {
    // Every box lies past the window's bottom edge before the bar is first rendered.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      bottom: 761,
    } as DOMRect);
    const { bar } = await create();
    expect(bar.classList).toContain('is-stuck');
  });
});
