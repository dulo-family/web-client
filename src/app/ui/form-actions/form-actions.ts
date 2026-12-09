import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { ProblemAlert } from '../problem-alert/problem-alert';

/**
 * The end of a form: its buttons (Save, Cancel) and what they say (a failed save with
 * `<dulo-problem-alert>`, "Saved"), as the form's last child. While the end of a long form is out
 * of sight, the bar sticks to the bottom of the window, so Save is always at hand; once scrolled
 * to, it rests in its place. While it sticks it has more room around the buttons, and the fields
 * blur and fade into it as they scroll in under it, with no hard edge between. A failed save
 * shows in the bar, where Save was pressed.
 */
@Component({
  selector: 'dulo-form-actions',
  imports: [ProblemAlert],
  host: { '[class.is-stuck]': 'stuck()' },
  template: `
    @if (error(); as error) {
      <dulo-problem-alert [error]="error" (reload)="reload.emit()" />
    }
    <div class="buttons"><ng-content /></div>
  `,
  styles: `
    :host {
      /* Room added above and below the buttons while it sticks. */
      --stuck-space: 0px;

      /* 1px past the window's edge, so it can tell when it sticks (see the class). */
      position: sticky;
      bottom: -1px;
      z-index: 1;
      display: grid;
      gap: var(--space-3);
      /*
       * The room it gets while sticking is taken back by its margins, so its outer size stays the
       * same and nothing around it moves when it sticks or comes to rest.
       */
      margin: calc(-1 * var(--stuck-space)) calc(-1 * var(--space-3));
      padding: calc(var(--space-3) + var(--stuck-space)) var(--space-3)
        calc(var(--space-3) + var(--stuck-space) + 1px + env(safe-area-inset-bottom, 0px));
      background: var(--color-bg);
      transition:
        padding var(--duration-fast) var(--ease-out),
        margin var(--duration-fast) var(--ease-out);
    }

    :host(.is-stuck) {
      --stuck-space: var(--space-2);
    }

    /*
     * Sticking, it has no hard top edge: the fields blur and fade into its background as they
     * scroll in under it. A strip above it blurs what's behind and fills with the background,
     * both from nothing at its top to all of it where it meets the bar.
     */
    :host::before {
      content: '';
      position: absolute;
      inset-inline: 0;
      bottom: 100%;
      height: var(--space-7);
      background: linear-gradient(to bottom, transparent, var(--color-bg));
      backdrop-filter: blur(var(--blur-edge));
      mask-image: linear-gradient(to top, black, transparent);
      opacity: 0;
      pointer-events: none;
      transition: opacity var(--duration-fast) var(--ease-out);
    }

    :host(.is-stuck)::before {
      opacity: 1;
    }

    .buttons {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3) var(--space-4);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormActions {
  /** A failed save, shown above the buttons; null for none. */
  readonly error = input<unknown>(null);
  /** Reload was pressed on a failed save (412): the page reads the record again. */
  readonly reload = output();

  /** Whether the bar sticks to the bottom of the window, over the rest of the form. */
  protected readonly stuck = signal(false);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const document = host.ownerDocument;
      const view = document.defaultView;
      if (!view) {
        return;
      }
      // Sticking, it lies 1px past the window's bottom edge; at rest it's inside the window. Asked
      // again whenever that may change: a scroll (of any element, so captured), a new window size,
      // or a new page size, as when the form's data arrives and the form grows past the window.
      // (An IntersectionObserver only answers when how much of it is seen crosses a threshold,
      // and a form that grows while it sticks crosses none.)
      const check = () =>
        this.stuck.set(
          host.getBoundingClientRect().bottom > document.documentElement.clientHeight + 0.5,
        );
      const options = { capture: true, passive: true };
      view.addEventListener('scroll', check, options);
      view.addEventListener('resize', check, options);
      const resizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
      resizes?.observe(document.body);
      check();
      destroyRef.onDestroy(() => {
        view.removeEventListener('scroll', check, options);
        view.removeEventListener('resize', check, options);
        resizes?.disconnect();
      });
    });
  }
}
