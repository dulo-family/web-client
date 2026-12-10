import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { LocaleService } from '../../core/i18n/locale.service';
import { YEAR_MIN } from '../../core/records/records';
import { daysInMonth, latestYear } from './date-draft';

/** Which part of a date the field holds. */
export type DatePartKind = 'year' | 'month' | 'day';

/** A choice of the part's list. */
interface PartOption {
  readonly value: string;
  readonly label: string;
}

let nextId = 0;

/** The months' names in the language ("May", "май"), January first. */
export function monthNames(language: string): readonly string[] {
  const format = new Intl.DateTimeFormat(language, { month: 'long', timeZone: 'UTC' });
  return Array.from({ length: 12 }, (_, month) => format.format(new Date(Date.UTC(2000, month))));
}

/** Text as compared while typing a month: lower case, without accents. */
function folded(text: string, language: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase(language);
}

/**
 * The year, the month or the day of a date: a field that takes typing, with a list to pick from
 * (ARIA combobox, the focus stays in the field), "—" while empty. The year and the day take
 * digits; the month takes the start of its name or its number, and goes back to the month chosen
 * unless the typing names one. The day's list has the days of the month (`year`, `month`); the
 * year's has the years that start with the digits typed, newest first and none after this year,
 * and for the end of a date (`from`, its start) none before the start, which it lists from on
 * opening.
 */
@Component({
  selector: 'dulo-date-part',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin],
  templateUrl: './date-part.html',
  styleUrl: './date-part.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DatePart {
  /** The part: digits for the year and the day, `1` to `12` for the month, empty for none. */
  readonly value = model('');
  readonly kind = input.required<DatePartKind>();
  readonly label = input.required<string>();
  /** The year and the month the day belongs to, for its list. */
  readonly year = input('');
  readonly month = input('');
  /** The year the year's list starts at before any typing. */
  readonly from = input('');
  readonly invalid = input(false);
  readonly describedBy = input<string | null>(null);

  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  protected readonly id = `dulo-date-part-${nextId++}`;
  protected readonly listId = `${this.id}-list`;
  protected readonly positions: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
  ];

  protected readonly open = signal(false);
  /** A month's name as typed while the list is open; null when not typing one. */
  private readonly typed = signal<string | null>(null);
  /** Typed into since the list opened, so the day's list shows the days that start so. */
  private readonly typing = signal(false);
  /** The option the arrow keys are on; -1 for none. */
  protected readonly active = signal(-1);
  protected readonly width = signal(0);

  protected readonly inputMode = computed(() => (this.kind() === 'month' ? 'text' : 'numeric'));
  protected readonly maxLength = computed(() =>
    this.kind() === 'year' ? 4 : this.kind() === 'day' ? 2 : null,
  );
  private readonly months = computed(() => monthNames(this.locale.active()));

  protected readonly text = computed(() => {
    if (this.kind() !== 'month') {
      return this.value();
    }
    const typed = this.typed();
    if (typed !== null) {
      return typed;
    }
    const month = Number(this.value());
    return month >= 1 && month <= 12 ? this.months()[month - 1] : '';
  });

  protected readonly options = computed<readonly PartOption[]>(() => {
    switch (this.kind()) {
      case 'month':
        return this.monthOptions();
      case 'day':
        return this.dayOptions();
      default:
        return this.yearOptions();
    }
  });

  /** Says why the list is empty. */
  protected readonly status = computed(() => {
    this.locale.active();
    if (this.options().length > 0) {
      return null;
    }
    switch (this.kind()) {
      case 'month':
        return this.transloco.translate('dateField.part.noMonth', { text: this.typed() ?? '' });
      case 'day':
        return this.transloco.translate('dateField.part.noDay', { days: this.days() });
      default: {
        const typed = this.typing() ? this.value().trim() : '';
        return typed
          ? this.transloco.translate('dateField.part.noYear', {
              text: typed,
              latest: String(latestYear()),
            })
          : this.transloco.translate('dateField.part.typeYear');
      }
    }
  });

  protected readonly activeId = computed(() =>
    this.open() && this.active() >= 0 ? this.optionId(this.active()) : null,
  );

  /** Moves the focus into the field. */
  focus(): void {
    this.field().nativeElement.focus();
  }

  protected optionId(index: number): string {
    return `${this.id}-option-${index}`;
  }

  protected toggle(): void {
    if (this.open()) {
      this.close(false);
    } else {
      this.openList();
    }
    this.focus();
  }

  /** Opens the list, on the chosen value when it has one. */
  protected openList(): void {
    if (this.open()) {
      return;
    }
    this.width.set(
      this.host.nativeElement.querySelector('.box')?.getBoundingClientRect().width ?? 0,
    );
    this.typed.set(null);
    this.typing.set(false);
    this.open.set(true);
    this.activate(this.options().findIndex((option) => option.value === this.value()));
  }

  protected onInput(event: Event): void {
    const element = event.target as HTMLInputElement;
    if (!this.open()) {
      this.openList();
    }
    this.typing.set(true);
    if (this.kind() === 'month') {
      this.typed.set(element.value);
      if (!element.value.trim()) {
        this.value.set('');
      }
      this.activate(element.value.trim() ? 0 : -1);
      return;
    }
    const digits = element.value.replace(/\D/g, '');
    // The field shows only the digits, also when the value stays the same.
    element.value = digits;
    this.value.set(digits);
    this.activate(-1);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const count = this.options().length;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!this.open()) {
          this.openList();
        } else if (count > 0) {
          this.activate((this.active() + 1) % count);
        }
        break;
      case 'ArrowUp':
        if (this.open()) {
          event.preventDefault();
          if (count > 0) {
            this.activate(this.active() <= 0 ? count - 1 : this.active() - 1);
          }
        }
        break;
      case 'Enter':
        // Open, Enter picks rather than sends the form.
        if (this.open()) {
          event.preventDefault();
          const option = this.options()[this.active()];
          if (option) {
            this.pick(option);
          } else {
            this.close(true);
          }
        }
        break;
      case 'Escape':
        if (this.open()) {
          event.preventDefault();
          event.stopPropagation();
          this.close(false);
        }
        break;
      case 'Tab':
        this.close(true);
        break;
    }
  }

  /** A click outside the list; one in the field itself leaves it open. */
  protected outsideClick(event: MouseEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node)) {
      this.close(true);
    }
  }

  protected pick(option: PartOption): void {
    this.value.set(option.value);
    this.close(false);
    this.focus();
  }

  /**
   * Closes the list. A month's name as typed becomes the month when it names one (`settle`), and
   * is dropped otherwise, so the field shows the month chosen.
   */
  protected close(settle: boolean): void {
    if (settle && this.kind() === 'month' && this.typed()?.trim()) {
      const options = this.options();
      if (options.length === 1) {
        this.value.set(options[0].value);
      }
    }
    this.typed.set(null);
    this.typing.set(false);
    this.open.set(false);
    this.active.set(-1);
  }

  private activate(index: number): void {
    this.active.set(index);
    if (index < 0) {
      return;
    }
    afterNextRender(
      () => document.getElementById(this.optionId(index))?.scrollIntoView?.({ block: 'nearest' }),
      { injector: this.injector },
    );
  }

  private monthOptions(): readonly PartOption[] {
    const language = this.locale.active();
    const typed = folded(this.typed()?.trim() ?? '', language);
    return this.months()
      .map((label, index) => ({ value: String(index + 1), label }))
      .filter(
        (option) =>
          !typed || folded(option.label, language).startsWith(typed) || option.value === typed,
      );
  }

  /** How many days the day's month has: 31 without a month, 29 in February without a year. */
  private days(): number {
    const month = Number(this.month());
    if (!(month >= 1 && month <= 12)) {
      return 31;
    }
    const year = Number(this.year().trim());
    return daysInMonth(year >= YEAR_MIN && year <= latestYear() ? year : 2000, month);
  }

  private dayOptions(): readonly PartOption[] {
    // While typing, the days that start with what is typed; opened, all of them.
    const typed = this.typing() ? this.value().trim() : '';
    return Array.from({ length: this.days() }, (_, index) => String(index + 1))
      .filter((day) => day.startsWith(typed))
      .map((day) => ({ value: day, label: day }));
  }

  /**
   * While typing, the years that start with the digits typed, newest first (18: 1899 down to 1800,
   * then 189 to 180 and 18); opened on an empty end, the years from the start's on. None after this
   * year, and for the end none before the start.
   */
  private yearOptions(): readonly PartOption[] {
    const latest = latestYear();
    const from = /^\d{1,4}$/.test(this.from().trim()) ? Number(this.from().trim()) : YEAR_MIN;
    const earliest = Math.max(from, YEAR_MIN);
    const typed = this.typing() ? this.value().trim() : '';
    let years: number[];
    if (typed) {
      years = Array.from({ length: latest - earliest + 1 }, (_, index) => latest - index).filter(
        (year) => String(year).startsWith(typed),
      );
    } else if (this.from().trim() && !this.value().trim() && earliest <= latest) {
      years = Array.from({ length: latest - earliest + 1 }, (_, index) => earliest + index);
    } else {
      years = [];
    }
    return years.map((year) => ({ value: String(year), label: String(year) }));
  }
}
