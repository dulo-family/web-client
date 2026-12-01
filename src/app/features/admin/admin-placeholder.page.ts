import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Page } from '../../ui/page/page';

/** Stands in for an administration page until it is built: just its title (route data `title`). */
@Component({
  selector: 'dulo-admin-placeholder-page',
  imports: [Page, TranslocoPipe],
  template: `<dulo-page [title]="title | transloco" />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPlaceholderPage {
  protected readonly title = inject(ActivatedRoute).snapshot.data['title'] as string;
}
