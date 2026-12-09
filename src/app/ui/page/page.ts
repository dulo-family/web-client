import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Loading } from '../loading/loading';

/**
 * A page inside the shell: its title and content, with the shell's page margins. Content marked
 * `pageTop` (e.g. a link back to a list) goes above the title, and content marked `pageActions`
 * (e.g. a "New …" button) beside it, wrapping below on narrow screens. A `subtitle` goes under the
 * title. A title that comes from data shows a placeholder, blurred, while `loading`. Everything,
 * the title included, is `--page-width` wide at most, left-aligned beside the navigation.
 */
@Component({
  selector: 'dulo-page',
  imports: [Loading],
  template: `
    <ng-content select="[pageTop]" />
    <div class="head">
      <div class="heading">
        <h1 class="title" [duloLoading]="loading()">{{ title() }}</h1>
        @if (subtitle(); as subtitle) {
          <p class="subtitle" [duloLoading]="loading()">{{ subtitle }}</p>
        }
      </div>
      <ng-content select="[pageActions]" />
    </div>
    <ng-content />
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, var(--page-width));
      align-content: start;
      gap: var(--space-5);
      padding: var(--space-6) var(--space-4);
    }

    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3) var(--space-4);
    }

    .heading {
      display: grid;
      gap: var(--space-1);
      min-width: 0;
    }

    .title {
      font-size: var(--text-2xl);
      overflow-wrap: anywhere;
    }

    .subtitle {
      color: var(--color-text-muted);
    }

    @media (min-width: 48rem) {
      :host {
        padding: var(--space-7);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Page {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly loading = input(false);
}
