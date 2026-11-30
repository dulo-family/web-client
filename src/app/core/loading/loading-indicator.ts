import { Injectable, computed, signal } from '@angular/core';

/**
 * Counts the page changes the app is waiting for. The loading bar shows while one is pending,
 * unless something hides it (the setup intro, the app's start).
 */
@Injectable({ providedIn: 'root' })
export class LoadingIndicator {
  private readonly pending = signal(0);
  private readonly hiders = signal(0);

  /** True while at least one page change hasn't finished. */
  readonly busy = computed(() => this.pending() > 0);
  /** True while something covers the page and the bar must stay out of sight. */
  readonly hidden = computed(() => this.hiders() > 0);

  /**
   * Counts one more pending task. Call the returned function when it has finished, failed or been
   * cancelled; calling it again does nothing, so every way out may call it.
   */
  begin(): () => void {
    return this.hold(this.pending);
  }

  /**
   * Keeps the bar out of sight until the returned function is called, e.g. while the setup intro
   * covers the page. Waits still count, so the bar appears afterwards if they go on.
   */
  hide(): () => void {
    return this.hold(this.hiders);
  }

  private hold(counter: ReturnType<typeof signal<number>>): () => void {
    counter.update((count) => count + 1);
    let released = false;
    return () => {
      if (!released) {
        released = true;
        counter.update((count) => count - 1);
      }
    };
  }
}
