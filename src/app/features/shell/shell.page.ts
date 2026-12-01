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
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { filter } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { CurrentUser } from '../../core/auth/current-user';
import { UnsavedChanges } from '../../core/unsaved/unsaved-changes';
import { action } from '../../ui/action/action';
import { AppBar } from '../../ui/app-bar/app-bar';
import { MenuAccount, UserMenu } from '../../ui/user-menu/user-menu';
import { Wordmark } from '../../ui/wordmark/wordmark';
import { ShellNav } from './shell-nav';

/** From this width on the navigation is a rail beside the page; `48rem` in shell.page.css too. */
export const WIDE_SCREEN = '(min-width: 48rem)';

/**
 * The frame around the app's own pages: the navigation as a side rail, or on small screens as a
 * drawer behind a menu button, the user menu at the top right, and the current page. It asks for
 * the current user, whose permissions decide which sections the navigation shows.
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
