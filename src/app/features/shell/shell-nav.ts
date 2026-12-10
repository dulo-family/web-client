import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { CurrentUser } from '../../core/auth/current-user';
import { Wordmark } from '../../ui/wordmark/wordmark';
import { UserTotals } from '../admin/users/user-totals';

interface NavLink {
  readonly path: string;
  /** Translation key of its label. */
  readonly label: string;
  /** Shows the number of users waiting for approval. */
  readonly waitingUsers?: boolean;
}

/** A page of the family tree's records, shown to users who may view its feature. */
interface RecordLink extends NavLink {
  readonly feature: string;
}

/** The family tree's records; families, events and changes join as their pages come. */
export const RECORD_LINKS: readonly RecordLink[] = [
  { path: '/people', label: 'shell.nav.people', feature: 'people' },
  { path: '/events', label: 'shell.nav.events', feature: 'events' },
  { path: '/places', label: 'shell.nav.places', feature: 'places' },
];

/** The administration pages, for users who may view `administration`. */
export const ADMIN_LINKS: readonly NavLink[] = [
  { path: '/admin/users', label: 'shell.nav.users', waitingUsers: true },
  { path: '/admin/tree', label: 'shell.nav.tree' },
  { path: '/admin/about', label: 'shell.nav.about' },
];

/**
 * The navigation's content: the wordmark and the sections the user may open (the family tree's
 * records, the administration), with the number of users waiting for approval beside Users. The
 * shell shows it as a side rail, or in a drawer on small screens.
 */
@Component({
  selector: 'dulo-shell-nav',
  imports: [RouterLink, RouterLinkActive, TranslocoPipe, Wordmark],
  templateUrl: './shell-nav.html',
  styleUrl: './shell-nav.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellNav {
  protected readonly user = inject(CurrentUser);
  protected readonly users = inject(UserTotals);
  protected readonly adminLinks = ADMIN_LINKS;
  /** The record pages the user may view; a feature switched off gives no permission either. */
  protected readonly recordLinks = computed(() =>
    RECORD_LINKS.filter((link) => this.user.can(link.feature, 'view')),
  );

  /** Shows a close button (in the drawer). */
  readonly closable = input(false, { transform: booleanAttribute });
  /** The close button was pressed. */
  readonly closed = output();
  /** A link was followed, so a drawer can close. */
  readonly navigated = output();
}
