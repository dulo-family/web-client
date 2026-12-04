import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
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

/** The administration pages, for users who may view `administration`. */
export const ADMIN_LINKS: readonly NavLink[] = [
  { path: '/admin/users', label: 'shell.nav.users', waitingUsers: true },
  { path: '/admin/tree', label: 'shell.nav.tree' },
  { path: '/admin/about', label: 'shell.nav.about' },
];

/**
 * The navigation's content: the wordmark and the sections the user may open, with the number of
 * users waiting for approval beside Users. The shell shows it as a side rail, or in a drawer on
 * small screens.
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

  /** Shows a close button (in the drawer). */
  readonly closable = input(false, { transform: booleanAttribute });
  /** The close button was pressed. */
  readonly closed = output();
  /** A link was followed, so a drawer can close. */
  readonly navigated = output();
}
