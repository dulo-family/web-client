import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  model,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** One access level the ladder offers. */
export interface LevelOption {
  readonly value: string;
  readonly label: string;
  /** What it allows beyond the level below it; the ladder puts a plus before it (but the lowest's). */
  readonly description: string;
  readonly disabled: boolean;
  /** The level the identity provider gives at every sign-in. */
  readonly fromProvider: boolean;
}

/**
 * The access levels as a ladder (`role="radiogroup"`): the highest at the top, each a card saying
 * what it adds (after a plus, but the lowest), joined by a rail that fills up to the chosen level. Levels below the chosen one
 * say they are included, and the identity provider's level says where it comes from. Arrow keys,
 * Home and End move between the enabled levels and pick them; Tab enters at the chosen one.
 */
@Component({
  selector: 'dulo-level-ladder',
  imports: [TranslocoPipe],
  template: `
    <div
      class="ladder"
      role="radiogroup"
      [attr.aria-labelledby]="labelledBy()"
      [attr.aria-describedby]="describedBy()"
    >
      @for (row of rows(); track row.value) {
        <div class="step">
          <span class="rail" aria-hidden="true">
            <span class="line" [class.hidden]="row.top" [class.filled]="row.aboveFilled"></span>
            <span class="dot" [class.filled]="row.filled"></span>
            <span class="line" [class.hidden]="row.bottom" [class.filled]="row.filled"></span>
          </span>
          <button
            type="button"
            role="radio"
            class="card"
            [class.chosen]="row.chosen"
            [class.included]="row.included"
            [attr.aria-checked]="row.chosen"
            [attr.data-value]="row.value"
            [tabIndex]="row.value === focusValue() ? 0 : -1"
            [disabled]="disabled() || row.disabled"
            (click)="value.set(row.value)"
            (keydown)="onKey($event)"
          >
            <span class="text">
              <span class="label">{{ row.label }}</span>
              <span class="description">
                @if (!row.bottom) {
                  <span class="plus" aria-hidden="true">+</span>
                }
                {{ row.description }}
              </span>
            </span>
            @if (row.fromProvider) {
              <span class="tag">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
                {{ 'admin.user.level.fromProvider' | transloco }}
              </span>
            } @else if (row.included) {
              <span class="tag included-tag">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M5 12l5 5L19 7" />
                </svg>
                {{ 'admin.user.level.included' | transloco }}
              </span>
            }
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .ladder {
      display: grid;
    }

    .step {
      display: grid;
      grid-template-columns: 1.25rem minmax(0, 1fr);
      gap: var(--space-3);
    }

    .rail {
      display: flex;
      flex-direction: column;
      align-items: center;
    }

    .line {
      flex: 1 1 0;
      width: 2px;
      min-height: var(--space-2);
      background: var(--color-border);
    }

    .line.filled {
      background: var(--color-accent);
    }

    .line.hidden {
      visibility: hidden;
    }

    .dot {
      flex: none;
      width: 0.875rem;
      height: 0.875rem;
      border: 2px solid var(--color-border);
      border-radius: var(--radius-full);
      background: var(--color-surface);
    }

    .dot.filled {
      border-color: var(--color-accent-strong);
      background: var(--color-accent);
    }

    .card {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2) var(--space-3);
      margin: var(--space-1) 0;
      padding: var(--space-3) var(--space-4);
      border: 2px solid var(--color-border);
      border-radius: var(--radius-md);
      background: none;
      text-align: start;
      cursor: pointer;
      transition:
        border-color var(--duration-fast) var(--ease-out),
        background-color var(--duration-fast) var(--ease-out);
    }

    .card:hover:not(:disabled) {
      border-color: var(--color-text-muted);
    }

    .card.included {
      border-color: var(--color-surface);
      background: var(--color-surface);
    }

    .card.chosen {
      border-color: var(--color-accent-strong);
      background: var(--color-surface);
      box-shadow: var(--shadow-raised);
    }

    .card:disabled {
      cursor: not-allowed;
    }

    .card:disabled:not(.chosen, .included) {
      opacity: 0.6;
    }

    .text {
      display: grid;
      gap: 2px;
    }

    .label {
      font-weight: var(--weight-medium);
    }

    .description {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }

    .plus {
      color: var(--color-accent-strong);
      font-weight: var(--weight-medium);
    }

    .tag {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      padding: 0 var(--space-2);
      border-radius: var(--radius-full);
      background: var(--color-surface-raised);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
      white-space: nowrap;
    }

    .included-tag {
      padding: 0;
      background: none;
      color: var(--color-accent-strong);
    }

    .tag svg {
      width: 0.875rem;
      height: 0.875rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.4;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LevelLadder {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The levels, from the fewest permissions to the most. */
  readonly options = input.required<readonly LevelOption[]>();
  readonly value = model<string | null>(null);
  readonly disabled = input(false);
  /** Id of the element that names the choice. */
  readonly labelledBy = input<string | null>(null);
  /** Id of the element that explains it. */
  readonly describedBy = input<string | null>(null);

  /** The levels as shown: the highest at the top. */
  protected readonly rows = computed(() => {
    const options = this.options();
    const chosen = options.findIndex((option) => option.value === this.value());
    return options
      .map((option, index) => ({
        ...option,
        chosen: index === chosen,
        included: index < chosen,
        filled: index <= chosen,
        aboveFilled: index + 1 <= chosen,
        top: index === options.length - 1,
        bottom: index === 0,
      }))
      .reverse();
  });
  private readonly enabled = computed(() =>
    this.disabled() ? [] : this.rows().filter((row) => !row.disabled),
  );
  /** The one level Tab stops at: the chosen one, else the first enabled one. */
  protected readonly focusValue = computed(() => {
    const enabled = this.enabled();
    return enabled.find((row) => row.value === this.value())?.value ?? enabled[0]?.value;
  });

  protected onKey(event: KeyboardEvent): void {
    const enabled = this.enabled();
    if (enabled.length === 0) {
      return;
    }
    const current = enabled.findIndex((row) => row.value === this.focusValue());
    // In the order shown: down goes to the level below.
    const next = {
      ArrowDown: current + 1,
      ArrowRight: current + 1,
      ArrowUp: current - 1,
      ArrowLeft: current - 1,
      Home: 0,
      End: enabled.length - 1,
    }[event.key];
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    const row = enabled[Math.min(Math.max(next, 0), enabled.length - 1)];
    this.value.set(row.value);
    this.host.nativeElement
      .querySelector<HTMLButtonElement>(`[data-value="${CSS.escape(row.value)}"]`)
      ?.focus();
  }
}
