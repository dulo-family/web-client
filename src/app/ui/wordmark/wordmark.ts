import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Logo } from '../logo/logo';
import { WORDMARK_PATH, WORDMARK_VIEW_BOX } from './wordmark-path';

/**
 * The logo and the "Dulo" wordmark side by side. The host's `font-size` is the wordmark's font
 * size: the logo is 0.95em, the gap 0.3em, and the text takes the current text color.
 */
@Component({
  selector: 'dulo-wordmark',
  imports: [Logo],
  template: `
    <span class="lockup">
      <dulo-logo class="mark" />
      <svg class="text" [attr.viewBox]="viewBox" aria-hidden="true" focusable="false">
        <path [attr.d]="path" />
      </svg>
    </span>
  `,
  styles: `
    /* The row is inside, so pages can set the host's display (block, none) without breaking it. */
    :host {
      display: inline-block;
      line-height: 1;
    }

    .lockup {
      display: flex;
      align-items: center;
      gap: 0.3em;
    }

    .mark {
      width: 0.95em;
    }

    /* The outline is 0.714em high, from the cap height to the round letters' overshoot. */
    .text {
      height: 0.714em;
      width: auto;
      fill: currentColor;
    }
  `,
  host: { role: 'img', 'aria-label': 'Dulo' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Wordmark {
  protected readonly path = WORDMARK_PATH;
  protected readonly viewBox = WORDMARK_VIEW_BOX;
}
