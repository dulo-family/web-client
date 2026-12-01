import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** A page inside the shell: its title and content, with the shell's page margins. */
@Component({
  selector: 'dulo-page',
  template: `
    <h1 class="title">{{ title() }}</h1>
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
}
