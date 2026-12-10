import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SEARCH_DELAY } from '../../core/api/list-address';
import { ProblemMessages } from '../../core/api/problem-messages';
import { LocaleService } from '../../core/i18n/locale.service';
import { Loading } from '../loading/loading';

/** A record the picker offers. */
export interface PickerOption {
  readonly id: string;
  /** How the record is named: in the option, and in the field once chosen. */
  readonly label: string;
  /** A line that tells it from records of the same name ("City · Auvergne-Rhône-Alpes, France"). */
  readonly detail: string;
  /** Why it can't be chosen; it then shows greyed, with this in place of its detail. */
  readonly disabled?: string | null;
}

/** What a search found: the first options, and whether there are more than those. */
export interface PickerResults {
  readonly options: readonly PickerOption[];
  readonly more: boolean;
}

/** Finds the records whose names match the text (all of them, A to Z, for an empty text). */
export type PickerSearch = (text: string) => Promise<PickerResults>;

let nextId = 0;

/**
 * Picks a record: a combobox (ARIA 1.2, the focus stays in the field) whose list comes from
 * `search`, called when the list opens and `SEARCH_DELAY` after typing stops. Opening it lists
 * records before any typing. Arrow keys move through the options (skipping those that can't be
 * chosen), Enter picks one; Escape, Tab or a click outside close the list and keep the value,
 * which changes only when an option is picked or the field is cleared. Closed, the field shows the
 * chosen record's label; `hint` and `error` go under it. As a list's filter, `filtering` marks it
 * as the filters' `active` fields are marked.
 */
@Component({
  selector: 'dulo-record-picker',
  host: { '[class.is-active]': 'filtering()' },
  imports: [CdkConnectedOverlay, CdkOverlayOrigin, Loading, TranslocoPipe],
  templateUrl: './record-picker.html',
  styleUrl: './record-picker.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecordPicker {
  /** The chosen record; null for none. */
  readonly value = model<PickerOption | null>(null);
  readonly label = input.required<string>();
  readonly search = input.required<PickerSearch>();
  readonly placeholder = input<string | null>(null);
  readonly hint = input<string | null>(null);
  /** What is wrong with the value; the field gets a red border and says it. */
  readonly error = input<string | null>(null);
  /** As a filter above a list: it narrows the list (a dot before the label, an accent border). */
  readonly filtering = input(false);

  private readonly transloco = inject(TranslocoService);
  private readonly problems = inject(ProblemMessages);
  private readonly locale = inject(LocaleService);
  private readonly delay = inject(SEARCH_DELAY);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  protected readonly id = `dulo-record-picker-${nextId++}`;
  protected readonly listId = `${this.id}-list`;
  protected readonly positions: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
  ];

  protected readonly open = signal(false);
  /** The text as typed while the list is open. */
  private readonly query = signal('');
  private readonly results = signal<PickerResults | null>(null);
  /** The text the shown results were found for. */
  private readonly searched = signal('');
  protected readonly searching = signal(false);
  private readonly searchError = signal<unknown>(null);
  /** The option the arrow keys are on; -1 for none. */
  protected readonly active = signal(-1);
  /** The list is as wide as the field. */
  protected readonly width = signal(0);

  protected readonly options = computed(() => this.results()?.options ?? []);
  protected readonly text = computed(() =>
    this.open() ? this.query() : (this.value()?.label ?? ''),
  );
  protected readonly activeId = computed(() =>
    this.open() && this.active() >= 0 ? this.optionId(this.active()) : null,
  );
  protected readonly status = computed(() => {
    this.locale.active();
    if (this.searching()) {
      return this.transloco.translate('recordPicker.searching');
    }
    const error = this.searchError();
    if (error) {
      return this.problems.message(error);
    }
    const results = this.results();
    if (!results) {
      return null;
    }
    const text = this.searched();
    if (results.options.length === 0) {
      return text
        ? this.transloco.translate('recordPicker.noMatch', { text })
        : this.transloco.translate('recordPicker.none');
    }
    if (results.more) {
      return this.transloco.translate('recordPicker.more', {
        count: results.options.length,
        typed: text ? 'yes' : 'no',
      });
    }
    return null;
  });
  protected readonly descriptions = computed(
    () =>
      [this.error() ? `${this.id}-error` : null, this.hint() ? `${this.id}-hint` : null]
        .filter(Boolean)
        .join(' ') || null,
  );

  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Counts the searches, so only the answer to the last one counts. */
  private searches = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  /** Moves the focus into the field. */
  focus(): void {
    this.field().nativeElement.focus();
  }

  protected optionId(index: number): string {
    return `${this.id}-option-${index}`;
  }

  /** Opens the list with the records before any typing (unless typing opens it). */
  protected openList(list = true): void {
    if (this.open()) {
      return;
    }
    this.width.set(
      this.host.nativeElement.querySelector('.box')?.getBoundingClientRect().width ?? 0,
    );
    this.open.set(true);
    this.query.set('');
    this.results.set(null);
    this.active.set(-1);
    if (list) {
      void this.find('');
    }
  }

  protected onInput(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    if (!this.open()) {
      this.openList(false);
    }
    this.query.set(text);
    this.active.set(-1);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.find(text.trim()), this.delay);
  }

  protected onKeydown(event: KeyboardEvent): void {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (this.open()) {
          this.move(1);
        } else {
          this.openList();
        }
        break;
      case 'ArrowUp':
        if (this.open()) {
          event.preventDefault();
          this.move(-1);
        }
        break;
      case 'Enter':
        // Open, Enter picks rather than sends the form.
        if (this.open()) {
          event.preventDefault();
          const option = this.options()[this.active()];
          if (option) {
            this.pick(option);
          }
        }
        break;
      case 'Escape':
        // Only the list closes, not a dialog the picker is in.
        if (this.open()) {
          event.preventDefault();
          event.stopPropagation();
          this.close();
        }
        break;
      case 'Tab':
        this.close();
        break;
    }
  }

  /** A click outside the list; one in the field itself leaves it open. */
  protected outsideClick(event: MouseEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node)) {
      this.close();
    }
  }

  protected pick(option: PickerOption): void {
    if (option.disabled) {
      return;
    }
    this.value.set(option);
    this.close();
    this.focus();
  }

  protected clear(): void {
    this.value.set(null);
    this.focus();
  }

  protected close(): void {
    clearTimeout(this.timer);
    this.searches++;
    this.open.set(false);
    this.searching.set(false);
    this.active.set(-1);
  }

  /** To the next option that can be chosen, round the ends. */
  private move(step: 1 | -1): void {
    const options = this.options();
    const count = options.length;
    const start = this.active() < 0 && step < 0 ? count : this.active();
    const index = Array.from(
      { length: count },
      (_, n) => (start + step * (n + 1) + 2 * count) % count,
    ).find((candidate) => !options[candidate].disabled);
    if (index === undefined) {
      return;
    }
    this.active.set(index);
    afterNextRender(
      () => document.getElementById(this.optionId(index))?.scrollIntoView({ block: 'nearest' }),
      { injector: this.injector },
    );
  }

  private async find(text: string): Promise<void> {
    const search = ++this.searches;
    this.searching.set(true);
    this.searchError.set(null);
    try {
      const results = await this.search()(text);
      if (search === this.searches) {
        this.results.set(results);
        this.searched.set(text);
        this.active.set(-1);
      }
    } catch (error: unknown) {
      if (search === this.searches) {
        this.results.set(null);
        this.searchError.set(error);
      }
    } finally {
      if (search === this.searches) {
        this.searching.set(false);
      }
    }
  }
}
