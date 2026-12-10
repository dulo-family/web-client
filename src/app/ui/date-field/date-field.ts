import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LocaleService } from '../../core/i18n/locale.service';
import { partialDate } from '../../core/records/dates';
import { RecordLabels } from '../../core/records/record-labels';
import { RecordOptions } from '../../core/records/record-options';
import { DATE_TEXT_MAX_LENGTH } from '../../core/records/records';
import { InputField, SelectField, SelectOption } from '../filters/filters';
import {
  DateDraft,
  DateField as DatePartField,
  DateMode,
  DatePartsDraft,
  dateProblems,
  dateValue,
} from './date-draft';
import { DatePart } from './date-part';

let nextId = 0;

/**
 * Edits a genealogical date. "How exact" comes first (exact, about, estimated, before, after,
 * between, or "only as written" for a date the source gives in words); then the year, the month
 * and the day side by side, and for "between" the end's below them, laid out the same. The source's
 * own words go in a field of their own (for "only as written", they are the date). Under it: what
 * is wrong, and how the date reads in the active language. Problems with what is typed show at
 * once; missing parts once `attempted` (a save was tried).
 */
@Component({
  selector: 'dulo-date-field',
  imports: [DatePart, InputField, SelectField, TranslocoPipe],
  templateUrl: './date-field.html',
  styleUrl: './date-field.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DateField {
  readonly value = model.required<DateDraft>();
  /** A save was tried: missing parts count as problems too. */
  readonly attempted = input(false);
  /** The fieldset's legend; "Date" by default. */
  readonly label = input<string | null>(null);

  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);
  private readonly labels = inject(RecordLabels);
  private readonly options = inject(RecordOptions);

  protected readonly id = `dulo-date-field-${nextId++}`;
  protected readonly errorsId = `${this.id}-errors`;
  protected readonly textMaxLength = DATE_TEXT_MAX_LENGTH;

  protected readonly modes = computed<readonly SelectOption[]>(() => [
    ...this.options.dateModifiers(),
    { value: 'text', label: this.translate('dateField.mode.text') },
  ]);
  protected readonly textOnly = computed(() => this.value().mode === 'text');
  protected readonly between = computed(() => this.value().mode === 'between');

  /** The problems shown: those with what is typed, and once a save was tried, missing parts. */
  protected readonly problems = computed(() =>
    dateProblems(this.value()).filter((problem) => !problem.missing || this.attempted()),
  );
  protected readonly messages = computed(() => {
    this.locale.active();
    return this.problems().map((problem) => {
      const params = problem.params ?? {};
      return this.transloco.translate(
        `dateField.problem.${problem.code}`,
        problem.code === 'noSuchDay'
          ? {
              month: partialDate(
                { year: Number(params['year']), month: Number(params['month']) },
                this.locale.active(),
              ),
              day: params['day'],
            }
          : params,
      );
    });
  });
  /** How the date reads ("about May 1890"); null for none, and while something is wrong. */
  protected readonly shown = computed(() => {
    const date = dateValue(this.value());
    return date ? this.labels.date(date) : null;
  });

  /** Whether a part is marked as wrong. */
  protected marked(field: DatePartField | 'text'): boolean {
    return this.problems().some((problem) => problem.field === field);
  }

  protected setMode(mode: string): void {
    this.value.update((draft) => ({ ...draft, mode: mode as DateMode }));
  }

  protected setPart(end: 'start' | 'end', part: keyof DatePartsDraft, text: string): void {
    this.value.update((draft) => ({ ...draft, [end]: { ...draft[end], [part]: text } }));
  }

  protected setText(text: string): void {
    this.value.update((draft) => ({ ...draft, text }));
  }

  private translate(key: string): string {
    this.locale.active();
    return this.transloco.translate(key);
  }
}
