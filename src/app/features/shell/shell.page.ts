import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { BreakpointObserver } from '@angular/cdk/layout';
import { createGlobalPositionStrategy } from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  TemplateRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { distinctUntilChanged, filter, map } from 'rxjs';
import { Me } from '../../core/api/api';
import { AuthService } from '../../core/auth/auth.service';
import { CurrentUser } from '../../core/auth/current-user';
import { pagePath } from '../../core/loading/page-path';
import { UnsavedChanges } from '../../core/unsaved/unsaved-changes';
import { action } from '../../ui/action/action';
import { AppBar } from '../../ui/app-bar/app-bar';
import { MenuAccount, UserMenu } from '../../ui/user-menu/user-menu';
import { Wordmark } from '../../ui/wordmark/wordmark';
import { UserTotals } from '../admin/users/user-totals';
import { ShellNav } from './shell-nav';

/** From this width on the navigation is a rail beside the page; `48rem` in shell.page.css too. */
export const WIDE_SCREEN = '(min-width: 48rem)';

/**
 * The frame around the app's own pages: the navigation as a side rail, or on small screens as a
 * drawer behind a menu button, the user menu at the top right, and the current page. It asks for
 * the current user, whose permissions decide which sections the navigation shows, and for
 * administrators reads the user counts again on every page change, for the number waiting for
 * approval (not when only the query changes, such as a list's filters).
 * When the user's permissions change, it leaves a page they may no longer open.
 */
@Component({
  selector: 'dulo-shell-page',
  imports: [AppBar, RouterLink, RouterOutlet, ShellNav, TranslocoPipe, UserMenu, Wordmark],
  templateUrl: './shell.page.html',
  styleUrl: './shell.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellPage {
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(Dialog);
  private readonly injector = inject(Injector);
  private readonly transloco = inject(TranslocoService);
  private readonly unsaved = inject(UnsavedChanges);
  private readonly drawerTemplate = viewChild.required<TemplateRef<unknown>>('drawer');
  private drawer: DialogRef | null = null;

  protected readonly user = inject(CurrentUser);
  protected readonly drawerOpen = signal(false);
  /** Always an account here: while it loads or can't be loaded, the menu still signs out. */
  protected readonly account = computed<MenuAccount>(() => ({
    name: this.user.name(),
    email: this.user.me()?.email ?? null,
  }));
  protected readonly signOut = action(() => this.auth.signOut(), { leavesPage: true });

  constructor() {
    void this.user.load();
    const totals = inject(UserTotals);
    const page = toSignal(
      inject(Router).events.pipe(
        filter((event) => event instanceof NavigationEnd),
        map((event) => pagePath(event.urlAfterRedirects)),
        distinctUntilChanged(),
      ),
    );
    effect(() => {
      page();
      if (this.user.can('administration', 'view')) {
        untracked(() => void totals.load());
      }
    });
    // When the user's permissions change (say they removed their own administrator role), the
    // guards decide again whether the open page may stay: routes with a permissionGuard run
    // their guards always (`runGuardsAndResolvers`), so this leads home from one no longer allowed.
    const router = inject(Router);
    let known: Me | null = null;
    effect(() => {
      const me = this.user.me();
      if (known && me && me !== known) {
        untracked(() => void router.navigateByUrl(router.url, { onSameUrlNavigation: 'reload' }));
      }
      known = me ?? known;
    });
    // A drawer left open while the window grows would cover the rail.
    inject(BreakpointObserver)
      .observe(WIDE_SCREEN)
      .pipe(
        filter((state) => state.matches),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.closeDrawer());
    inject(DestroyRef).onDestroy(() => this.closeDrawer());
  }

  /** Signs out, after asking when a page has unsaved changes (sign-out leaves the app). */
  protected async requestSignOut(): Promise<void> {
    if (!this.signOut.busy() && (await this.unsaved.confirmLeave())) {
      await this.signOut();
    }
  }

  protected openDrawer(): void {
    if (this.drawer) {
      return;
    }
    const drawer = this.dialog.open(this.drawerTemplate(), {
      ariaLabel: this.transloco.translate('shell.nav.label'),
      panelClass: 'dulo-drawer',
      backdropClass: 'dulo-drawer-backdrop',
      positionStrategy: createGlobalPositionStrategy(this.injector).left('0').top('0'),
      height: '100%',
    });
    this.drawer = drawer;
    this.drawerOpen.set(true);
    drawer.closed.subscribe(() => {
      this.drawer = null;
      this.drawerOpen.set(false);
    });
  }

  protected closeDrawer(): void {
    this.drawer?.close();
  }
}
