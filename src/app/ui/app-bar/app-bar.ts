import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The bar at the top of every page: whatever the page puts at its start (`[start]`), and the
 * rest, usually `<dulo-user-menu>`, at its end.
 */
@Component({
  selector: 'dulo-app-bar',
  template: `
    <div class="start"><ng-content select="[start]" /></div>
    <div class="end"><ng-content /></div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      min-height: 3.5rem;
      padding: var(--space-2) var(--space-4);
    }

    .start,
    .end {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-width: 0;
    }
  `,
  host: { role: 'banner' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppBar {}
