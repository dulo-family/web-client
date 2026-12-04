import { ChangeDetectionStrategy, Component, input, model, numberAttribute } from '@angular/core';

let nextId = 0;

/** An option of a `<dulo-select-field>`: its value and its label, already translated. */
export interface SelectOption {
  readonly value: string;
  readonly label: string;
}

/**
 * A compact labeled search field for the filters above a list. It reports every keystroke; the
 * list decides when to search. `active` marks it as narrowing the list (a dot before the label
 * and an accent border).
 */
@Component({
  selector: 'dulo-search-field',
  host: { '[class.is-active]': 'active()' },
  template: `
    <label class="label" [for]="id">{{ label() }}</label>
    <span class="control">
      <input
        class="field search"
        type="search"
        autocomplete="off"
        spellcheck="false"
        [id]="id"
        [value]="value()"
        [attr.maxlength]="maxLength() ?? null"
        (input)="onInput($event)"
      />
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="11" cy="11" r="6" />
        <path d="M20 20l-4.5-4.5" />
      </svg>
    </span>
  `,
  styleUrl: './filters.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchField {
  readonly value = model('');
  readonly label = input.required<string>();
  /** The search is in use: it narrows the list. */
  readonly active = input(false);
  readonly maxLength = input<number | undefined, unknown>(undefined, {
    transform: (value: unknown) => (value == null ? undefined : numberAttribute(value)),
  });

  protected readonly id = `dulo-search-field-${nextId++}`;

  protected onInput(event: Event): void {
    this.value.set((event.target as HTMLInputElement).value);
  }
}

/**
 * A compact labeled drop-down (the browser's own `<select>`) for the filters above a list.
 * `active` marks a choice other than the default, as on `<dulo-search-field>`.
 */
@Component({
  selector: 'dulo-select-field',
  host: { '[class.is-active]': 'active()' },
  template: `
    <label class="label" [for]="id">{{ label() }}</label>
    <span class="control">
      <select class="field" [id]="id" (change)="onChange($event)">
        @for (option of options(); track option.value) {
          <option [value]="option.value" [selected]="option.value === value()">
            {{ option.label }}
          </option>
        }
      </select>
      <svg class="chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </span>
  `,
  styleUrl: './filters.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectField {
  readonly value = model('');
  readonly label = input.required<string>();
  readonly options = input.required<readonly SelectOption[]>();
  /** The choice differs from the default. */
  readonly active = input(false);

  protected readonly id = `dulo-select-field-${nextId++}`;

  protected onChange(event: Event): void {
    this.value.set((event.target as HTMLSelectElement).value);
  }
}
