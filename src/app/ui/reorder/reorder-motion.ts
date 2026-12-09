import { DOCUMENT, ElementRef, Injector, afterNextRender, inject } from '@angular/core';

/** Runs `change`, which reorders the items, marks `moved` and then runs `after` (e.g. focus). */
export type Reorder = (moved: string, change: () => void, after?: () => void) => void;

/**
 * Shows a change that reorders items: after the next render each item slides from where it was to
 * its new place (`--duration-normal`, `--ease-out`), and the one that moved gets the class `moved`
 * for a moment, for a highlight in the page's styles. With reduced motion the items don't slide.
 * Items are the host's elements matching `selector`, told apart by their `data-key`. Call it in an
 * injection context (a field of the component that holds the items).
 */
export function injectReorderMotion(selector: string): Reorder {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const injector = inject(Injector);
  const window = inject(DOCUMENT).defaultView;
  const items = () => [...host.querySelectorAll<HTMLElement>(selector)];

  return (moved, change, after) => {
    const before = new Map(items().map((item) => [item.dataset['key'], item.offsetTop]));
    change();
    afterNextRender(
      () => {
        const still = window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        const style = window?.getComputedStyle(host);
        const duration = parseFloat(style?.getPropertyValue('--duration-normal') ?? '') || 0;
        const easing = style?.getPropertyValue('--ease-out').trim() || 'ease-out';
        for (const item of items()) {
          const from = before.get(item.dataset['key']);
          const by = from === undefined ? 0 : from - item.offsetTop;
          if (by !== 0 && !still && duration > 0) {
            item.animate?.([{ transform: `translateY(${by}px)` }, { transform: 'none' }], {
              duration,
              easing,
            });
          }
          if (item.dataset['key'] === moved) {
            // Taken off and put back, so the highlight starts over on every move.
            item.classList.remove('moved');
            void item.offsetWidth;
            item.classList.add('moved');
          }
        }
        after?.();
      },
      { injector },
    );
  };
}
