import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth/auth.service';
import { CurrentUser } from '../../core/auth/current-user';
import { action } from '../../ui/action/action';
import { AppBar } from '../../ui/app-bar/app-bar';
import { Button } from '../../ui/button/button';
import { MenuAccount, UserMenu } from '../../ui/user-menu/user-menu';
import { Wordmark } from '../../ui/wordmark/wordmark';
import { SetupStore } from './setup.store';

/**
 * Shown once after the setup: the tree is ready. The setup has cleared its store by now, so the
 * account comes from the current user, as in the app.
 */
@Component({
  selector: 'dulo-setup-done-page',
  imports: [AppBar, Button, RouterLink, TranslocoPipe, UserMenu, Wordmark],
  template: `
    <dulo-app-bar>
      <dulo-user-menu
        [account]="account()"
        [loading]="user.loading()"
        [busy]="signOut.busy()"
        (signOut)="signOut()"
      />
    </dulo-app-bar>
    <main class="done">
      <dulo-wordmark class="brand" />
      <h1 #heading tabindex="-1">
        {{ 'setup.done.title' | transloco: { name: store.finishedTreeName() } }}
      </h1>
      <p>{{ 'setup.done.text' | transloco }}</p>
      <a duloButton size="large" routerLink="/">{{ 'setup.done.home' | transloco }}</a>
    </main>
  `,
  styles: `
    .done {
      display: grid;
      justify-items: center;
      gap: var(--space-5);
      max-width: 36rem;
      margin: 0 auto;
      padding: var(--space-8) var(--space-4);
      text-align: center;
      animation: step-in var(--duration-slow) var(--ease-out);
    }

    .brand {
      font-size: var(--text-2xl);
    }

    h1 {
      font-size: var(--text-2xl);
    }

    h1:focus {
      outline: none;
    }

    @keyframes step-in {
      from {
        opacity: 0;
        transform: translateY(var(--space-3));
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SetupDonePage {
  protected readonly store = inject(SetupStore);
  private readonly auth = inject(AuthService);
  protected readonly user = inject(CurrentUser);
  protected readonly account = computed<MenuAccount | null>(() =>
    this.auth.userId() === null
      ? null
      : { name: this.user.name(), email: this.user.me()?.email ?? null },
  );
  protected readonly signOut = action(() => this.auth.signOut(), { leavesPage: true });
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  constructor() {
    void this.user.load();
    afterNextRender(() => this.heading().nativeElement.focus());
  }
}
