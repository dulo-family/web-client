import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { LoadingIndicator } from '../../core/loading/loading-indicator';

/** Waits shorter than this never show the bar; as --duration-fast in tokens.css. */
export const LOADING_SHOW_DELAY_MS = 150;
/** Filling up to the end, then fading out: each takes this long; as --duration-normal. */
export const LOADING_FINISH_MS = 250;
/** Where the bar heads while waiting: only the end of the wait fills it. */
const CEILING = 0.9;

type State = 'idle' | 'waiting' | 'running' | 'finishing';

/**
 * A progress line at the top of the window while the app waits for the server or a page change.
 * It appears only after a short delay, so quick waits don't flicker. While the wait goes on it
 * grows smoothly from the left towards 90%, slower and slower (one long CSS transition); when it's
 * over it glides to the full width and fades out. Screen readers skip it: pages announce what they
 * load themselves.
 */
@Component({
  selector: 'dulo-loading-bar',
  template: `<div class="bar" [class]="state()" [style.--progress]="progress()"></div>`,
  styleUrl: './loading-bar.css',
  host: { 'aria-hidden': 'true' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoadingBar {
  private readonly indicator = inject(LoadingIndicator);
  protected readonly state = signal<State>('idle');
  /** 0 to 1: how much of the width the bar heads for. */
  protected readonly progress = signal(0);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const busy = this.indicator.busy();
      const hidden = this.indicator.hidden();
      untracked(() => {
        if (hidden) {
          this.reset();
        } else if (busy) {
          this.start();
        } else {
          this.finish();
        }
      });
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  private start(): void {
    // While it fills up, a new wait waits for it: it starts again from the left afterwards.
    if (this.state() === 'idle') {
      this.state.set('waiting');
      this.timer = setTimeout(() => {
        this.state.set('running');
        this.progress.set(CEILING);
      }, LOADING_SHOW_DELAY_MS);
    }
  }

  private finish(): void {
    if (this.state() === 'waiting') {
      // Over before the bar appeared.
      this.reset();
    } else if (this.state() === 'running') {
      this.state.set('finishing');
      this.progress.set(1);
      this.timer = setTimeout(() => {
        this.state.set('idle');
        this.timer = setTimeout(() => this.resetThenResume(), LOADING_FINISH_MS);
      }, LOADING_FINISH_MS);
    }
  }

  private resetThenResume(): void {
    this.reset();
    if (this.indicator.busy() && !this.indicator.hidden()) {
      this.start();
    }
  }

  private reset(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.state.set('idle');
    this.progress.set(0);
  }
}
