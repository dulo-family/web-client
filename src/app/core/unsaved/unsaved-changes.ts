import { DOCUMENT, DestroyRef, Injectable, Signal, computed, inject, signal } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { ConfirmDialog } from '../../ui/dialog/confirm-dialog';

/**
 * Keeps unsaved changes from being lost unnoticed. A page with a form tracks whether it has
 * changes (`track(changed)`); then leaving it inside the app (`unsavedChangesGuard`) asks in a
 * dialog first, and leaving the app (reload, closing the tab, another site) gets the browser's own
 * question. Whatever leaves the app by itself, like sign-out, asks with `confirmLeave()` first.
 */
@Injectable({ providedIn: 'root' })
export class UnsavedChanges {
  private readonly dialog = inject(ConfirmDialog);
  private readonly transloco = inject(TranslocoService);
  private readonly sources = signal<readonly Signal<boolean>[]>([]);
  /** Leaving the app was confirmed, so the browser mustn't ask again. */
  private leaving = false;

  /** True while any tracked page has unsaved changes. */
  readonly any = computed(() => this.sources().some((changed) => changed()));

  constructor() {
    const window = inject(DOCUMENT).defaultView;
    const warn = (event: BeforeUnloadEvent) => {
      if (this.any() && !this.leaving) {
        event.preventDefault();
      }
    };
    window?.addEventListener('beforeunload', warn);
    inject(DestroyRef).onDestroy(() => window?.removeEventListener('beforeunload', warn));
  }

  /**
   * Counts `changed` until the calling component is destroyed. Call it in an injection context
   * (e.g. a field), and put `unsavedChangesGuard` on the page's route.
   */
  track(changed: Signal<boolean>): void {
    this.sources.update((sources) => [...sources, changed]);
    inject(DestroyRef).onDestroy(() =>
      this.sources.update((sources) => sources.filter((source) => source !== changed)),
    );
  }

  /** Whether to go ahead: true without unsaved changes, else the user's answer. */
  confirmDiscard(): Promise<boolean> {
    if (!this.any()) {
      return Promise.resolve(true);
    }
    const t = (key: string) => this.transloco.translate(`unsavedChanges.${key}`);
    return this.dialog.confirm({
      title: t('title'),
      message: t('message'),
      confirm: t('discard'),
      cancel: t('keep'),
    });
  }

  /** As `confirmDiscard()`, before leaving the app: once confirmed, the browser doesn't ask again. */
  async confirmLeave(): Promise<boolean> {
    const confirmed = await this.confirmDiscard();
    this.leaving ||= confirmed;
    return confirmed;
  }
}

/** On the route of a page that tracks unsaved changes: asks before leaving it. */
export const unsavedChangesGuard: CanDeactivateFn<unknown> = () =>
  inject(UnsavedChanges).confirmDiscard();
