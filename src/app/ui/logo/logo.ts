import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Dulo's logo: a tamga on a Honey tile, the same in light and dark (as `public/favicon.svg`). It
 * is 1em square, so the host's `font-size` or `width` sizes it. Decorative: give the surrounding
 * element the accessible name.
 */
@Component({
  selector: 'dulo-logo',
  template: `
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect class="tile" width="32" height="32" rx="7" />
      <g class="ink" transform="translate(4.8 4.8) scale(0.7)">
        <path d="M3 16H8V29H3Z" />
        <path d="M24 16H29V29H24Z" />
        <path d="M13.5 29V17.04L3 6.54L6.54 3L16 12.46L25.46 3L29 6.54L18.5 17.04V29Z" />
      </g>
    </svg>
  `,
  styles: `
    :host {
      display: inline-block;
      width: 1em;
      aspect-ratio: 1;
      flex: none;
    }

    svg {
      width: 100%;
      height: 100%;
    }

    .tile {
      fill: var(--color-brand);
    }

    .ink {
      fill: var(--color-brand-ink);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Logo {}
