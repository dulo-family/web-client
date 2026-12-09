import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injectable,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { LoadingIndicator } from '../../core/loading/loading-indicator';
import { Button } from '../button/button';

/** A thing a confirmation is about. */
export interface ConfirmItem {
  readonly text: string;
  /** The app's page about it (`/people/{id}`), opened in a new tab so the dialog stays. */
  readonly href?: string | null;
}

/** What a confirmation asks, in the active language. */
export interface ConfirmOptions {
  readonly title: string;
  /**
   * Things the question is about, listed between the title and the message: the first
   * `CONFIRM_ITEMS_SHOWN`, then "And 3 more", which shows the rest in the same list.
   */
  readonly items?: readonly ConfirmItem[];
  readonly message: string;
  /** The button that goes ahead. */
  readonly confirm: string;
  /** The button that stays; it has the focus when the dialog opens. */
  readonly cancel: string;
  /** Going ahead destroys something: the button that does it is red. */
  readonly danger?: boolean;
}

let nextId = 0;

/** How many items a confirmation lists before "And 3 more". */
export const CONFIRM_ITEMS_SHOWN = 5;

/** The dialog's content; open it through `ConfirmDialog`. */
@Component({
  selector: 'dulo-confirm-dialog',
  imports: [Button, TranslocoPipe],
  template: `
    <h2 class="title" [id]="id + '-title'">{{ data.title }}</h2>
    @if (items().length > 0) {
      <div class="items">
        <ul class="item-list">
          @for (item of items(); track $index) {
            @if (item.href) {
              <li>
                <a class="item-link" [href]="item.href" target="_blank" rel="noopener"
                  >{{ item.text
                  }}<span class="new-tab"
                    >&#8288;<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                      <path d="M14 5h5v5M19 5l-8 8M17 14v5H5V7h5" /></svg
                    ><span class="visually-hidden"> {{ 'dialog.newTab' | transloco }}</span></span
                  ></a
                >
              </li>
            } @else {
              <li tabindex="-1">{{ item.text }}</li>
            }
          }
        </ul>
        @if (hiddenItems() > 0) {
          <button type="button" class="more" aria-expanded="false" (click)="showAll()">
            {{ 'dialog.moreItems' | transloco: { count: hiddenItems() } }}
          </button>
        }
      </div>
    }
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
      <button
        duloButton
        type="button"
        [variant]="data.danger ? 'danger-filled' : 'primary'"
        (click)="ref.close(true)"
      >
        {{ data.confirm }}
      </button>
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

    .items {
      display: grid;
      justify-items: start;
      gap: var(--space-2);
    }

    /* Scrolls once there are more than fit, so the buttons stay in sight. */
    .item-list {
      display: grid;
      gap: var(--space-2);
      justify-self: stretch;
      max-height: min(15rem, 40vh);
      padding-inline-start: var(--space-5);
      overflow-y: auto;
      overflow-wrap: anywhere;
    }

    .item-link {
      color: var(--color-accent-strong);
      text-underline-offset: 0.2em;
    }

    /*
     * The icon goes with the last word: no space before it, a word joiner, and no wrapping inside,
     * so it never starts a line of its own.
     */
    .new-tab {
      white-space: nowrap;
    }

    .item-link svg {
      display: inline-block;
      width: 1rem;
      height: 1rem;
      margin-inline-start: var(--space-1);
      vertical-align: -0.125em;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .more {
      padding: var(--space-1) 0;
      border: 0;
      background: none;
      color: var(--color-accent-strong);
      font-size: var(--text-sm);
      font-weight: var(--weight-medium);
      text-decoration: underline;
      text-underline-offset: 0.2em;
      cursor: pointer;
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
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  private readonly expanded = signal(false);
  private readonly allItems = this.data.items ?? [];
  protected readonly items = computed(() =>
    this.expanded() ? this.allItems : this.allItems.slice(0, CONFIRM_ITEMS_SHOWN),
  );
  protected readonly hiddenItems = computed(() => this.allItems.length - this.items().length);

  /** Lists every item, and moves the focus to the first one that was hidden. */
  protected showAll(): void {
    this.expanded.set(true);
    afterNextRender(
      () => {
        const first = this.host.nativeElement.querySelectorAll('.item-list > li')[
          CONFIRM_ITEMS_SHOWN
        ] as HTMLElement | undefined;
        (first?.querySelector('a') ?? first)?.focus();
      },
      { injector: this.injector },
    );
  }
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
