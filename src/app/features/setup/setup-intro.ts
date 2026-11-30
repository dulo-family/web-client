import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { Logo } from '../../ui/logo/logo';

/** The intro's length, as --duration-intro in tokens.css; also the fallback if `animationend` never fires. */
export const SETUP_INTRO_MS = 2200;

/**
 * The logo, which stays for a second and then blurs and fades away, over the setup: the first
 * thing people see of a new Dulo. It plays whenever the setup is the first page the app opens (a
 * reload, or opening the address), on any step, but not when the app arrives there later, as
 * after the sign-in redirect, which first opens `/auth/callback`. Never with reduced motion.
 */
@Component({
  selector: 'dulo-setup-intro',
  imports: [Logo],
  template: `
    @if (playing()) {
      <div class="intro" aria-hidden="true" (animationend)="ended($event)">
        <dulo-logo class="logo" />
      </div>
    }
  `,
  styleUrl: './setup-intro.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SetupIntro {
  private readonly document = inject(DOCUMENT);
  /** False until the app's first navigation has finished, i.e. while that one opens the setup. */
  private readonly firstPage = !inject(Router).navigated;
  protected readonly playing = signal(this.firstPage && !this.prefersReducedMotion());

  constructor() {
    if (!this.playing()) {
      return;
    }
    const fallback = setTimeout(() => this.playing.set(false), SETUP_INTRO_MS + 200);
    inject(DestroyRef).onDestroy(() => clearTimeout(fallback));
  }

  /** The logo's own animation bubbles up too; only the overlay's fade ends the intro. */
  protected ended(event: AnimationEvent): void {
    if (event.target === event.currentTarget) {
      this.playing.set(false);
    }
  }

  private prefersReducedMotion(): boolean {
    return (
      this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    );
  }
}
