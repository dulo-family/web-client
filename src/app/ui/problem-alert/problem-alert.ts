import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { isProblem } from '../../core/api/problem';
import { ProblemMessages } from '../../core/api/problem-messages';
import { LocaleService } from '../../core/i18n/locale.service';
import { Button } from '../button/button';

/**
 * A failed request's message (`role="alert"`), in the active language. When someone else changed
 * the record first (412 `concurrent-modification`), it offers Reload, which the page answers by
 * loading the current version.
 */
@Component({
  selector: 'dulo-problem-alert',
  imports: [Button, TranslocoPipe],
  template: `
    <p class="message" role="alert">{{ message() }}</p>
    @if (conflict()) {
      <button duloButton variant="secondary" type="button" (click)="reload.emit()">
        {{ 'problemAlert.reload' | transloco }}
      </button>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3) var(--space-4);
      padding: var(--space-3) var(--space-4);
      border: var(--border-width) solid var(--color-danger);
      border-radius: var(--radius-md);
    }

    .message {
      flex: 1 1 16rem;
      color: var(--color-danger);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProblemAlert {
  private readonly problems = inject(ProblemMessages);
  private readonly locale = inject(LocaleService);

  /** The error from HttpClient, or a problem. */
  readonly error = input.required<unknown>();
  /** Reload was pressed (only offered on `concurrent-modification`). */
  readonly reload = output();

  protected readonly conflict = computed(() => isProblem(this.error(), 'concurrent-modification'));
  protected readonly message = computed(() => {
    this.locale.active();
    return this.problems.message(this.error());
  });
}
