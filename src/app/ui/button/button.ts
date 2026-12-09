import { Directive, input } from '@angular/core';

/** `danger` (outlined) starts something destructive; `danger-filled` confirms it. */
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'danger-filled';
export type ButtonSize = 'medium' | 'large';

/** Styles a `<button>` or `<a>` as a button (styles in `src/styles/button.css`). */
@Directive({
  selector: 'button[duloButton], a[duloButton]',
  host: {
    class: 'button',
    '[class.button--secondary]': 'variant() === "secondary"',
    '[class.button--danger]': 'variant() === "danger"',
    '[class.button--danger-filled]': 'variant() === "danger-filled"',
    '[class.button--large]': 'size() === "large"',
  },
})
export class Button {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('medium');
}
