import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { LoadingIndicator } from '../../core/loading/loading-indicator';
import { Button } from '../button/button';

/** What a confirmation asks, in the active language. */
export interface ConfirmOptions {
  readonly title: string;
  readonly message: string;
  /** The button that goes ahead. */
  readonly confirm: string;
  /** The button that stays; it has the focus when the dialog opens. */
  readonly cancel: string;
}

let nextId = 0;

/** The dialog's content; open it through `ConfirmDialog`. */
@Component({
  selector: 'dulo-confirm-dialog',
  imports: [Button],
  template: `
    <h2 class="title" [id]="id + '-title'">{{ data.title }}</h2>
    <p class="message" [id]="id + '-message'">{{ data.message }}</p>
    <div class="actions">
      <button
        duloButton
        variant="secondary"
        type="button"
        data-autofocus
        (click)="ref.close(false)"
      >
        {{ data.cancel }}
      </button>
      <button duloButton type="button" (click)="ref.close(true)">{{ data.confirm }}</button>
    </div>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
      padding: var(--space-5);
    }

    .title {
      font-size: var(--text-lg);
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--space-3);
      margin-top: var(--space-2);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialogContent {
  protected readonly data = inject<ConfirmOptions & { readonly id: string }>(DIALOG_DATA);
  protected readonly id = this.data.id;
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
}

/**
 * Asks the user to confirm something in a modal dialog (`role="alertdialog"`, CDK Dialog). Escape
 * and a click beside it count as no. The loading bar stays out of sight while it is open, also when
 * it opens in the middle of a page change (a guard asking).
 */
@Injectable({ providedIn: 'root' })
export class ConfirmDialog {
  private readonly dialog = inject(Dialog);
  private readonly loading = inject(LoadingIndicator);

  /** True when the user went ahead. */
  async confirm(options: ConfirmOptions): Promise<boolean> {
    const id = `dulo-confirm-${nextId++}`;
    const ref = this.dialog.open<boolean, unknown, ConfirmDialogContent>(ConfirmDialogContent, {
      data: { ...options, id },
      role: 'alertdialog',
      ariaLabelledBy: `${id}-title`,
      ariaDescribedBy: `${id}-message`,
      autoFocus: '[data-autofocus]',
      panelClass: 'dulo-dialog',
      backdropClass: 'dulo-dialog-backdrop',
    });
    const show = this.loading.hide();
    try {
      return (await firstValueFrom(ref.closed)) === true;
    } finally {
      show();
    }
  }
}
