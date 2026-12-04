import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

let nextId = 0;

/**
 * An on/off switch (`role="switch"`) with a label, an optional description and an optional note,
 * marked with a lock, on why it can't be changed.
 */
@Component({
  selector: 'dulo-toggle',
  template: `
    <button
      type="button"
      role="switch"
      class="switch"
      [id]="id"
      [attr.aria-checked]="checked()"
      [attr.data-autofocus]="initialFocus() ? '' : null"
      [attr.aria-labelledby]="id + '-label'"
      [attr.aria-describedby]="describedBy()"
      [disabled]="disabled()"
      (click)="checked.set(!checked())"
    >
      <span class="thumb"></span>
    </button>
    <span class="text">
      <label class="label" [id]="id + '-label'" [for]="id">{{ label() }}</label>
      @if (description(); as description) {
        <span class="description" [id]="id + '-description'">{{ description }}</span>
      }
      @if (note(); as note) {
        <span class="note" [id]="id + '-note'">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          {{ note }}
        </span>
      }
    </span>
  `,
  styleUrl: './toggle.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Toggle {
  readonly checked = model(false);
  readonly label = input.required<string>();
  readonly description = input<string | null>(null);
  /** Why the switch can't be changed, e.g. the server configuration sets it. */
  readonly note = input<string | null>(null);
  readonly disabled = input(false);
  /** Marks the switch as the field a setup step focuses when it opens. */
  readonly initialFocus = input(false);

  protected readonly id = `dulo-toggle-${nextId++}`;
  protected readonly describedBy = computed(
    () =>
      [this.description() && `${this.id}-description`, this.note() && `${this.id}-note`]
        .filter(Boolean)
        .join(' ') || null,
  );
}
