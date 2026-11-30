import { Directive, booleanAttribute, input } from '@angular/core';

/**
 * Marks content whose data is still loading: while `duloLoading` is true it shows blurred and
 * faded (with placeholder text in it) and is `aria-busy`; when the data arrives it clears. For
 * data a page loads after it has opened; page changes have the loading bar at the top.
 */
@Directive({
  selector: '[duloLoading]',
  host: {
    class: 'loadable',
    '[class.is-loading]': 'duloLoading()',
    '[attr.aria-busy]': 'duloLoading() || null',
  },
})
export class Loading {
  readonly duloLoading = input(false, { transform: booleanAttribute });
}
