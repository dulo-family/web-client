import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

/** Stands in for an administration page until it is built: just its title (route data `title`). */
@Component({
  selector: 'dulo-admin-placeholder-page',
  imports: [TranslocoPipe],
  template: `<h1>{{ title | transloco }}</h1>`,
  styles: `
    :host {
      display: block;
      padding: var(--space-6) var(--space-4);
    }

    h1 {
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
export class AdminPlaceholderPage {
  protected readonly title = inject(ActivatedRoute).snapshot.data['title'] as string;
}
