import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Loading } from '../loading/loading';

/**
 * A page inside the shell: its title and content, with the shell's page margins. Content marked
 * `pageTop` (e.g. a link back to a list) goes above the title. A title that comes from data shows
 * a placeholder, blurred, while `loading`.
 */
@Component({
  selector: 'dulo-page',
  imports: [Loading],
  template: `
    <ng-content select="[pageTop]" />
    <h1 class="title" [duloLoading]="loading()">{{ title() }}</h1>
    <ng-content />
  `,
  styles: `
    :host {
      display: grid;
      align-content: start;
      gap: var(--space-5);
      padding: var(--space-6) var(--space-4);
    }

    .title {
      font-size: var(--text-2xl);
      overflow-wrap: anywhere;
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
  readonly loading = input(false);
}
