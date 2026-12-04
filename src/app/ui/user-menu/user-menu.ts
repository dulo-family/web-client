import {
  CdkMenu,
  CdkMenuGroup,
  CdkMenuItem,
  CdkMenuItemRadio,
  CdkMenuTrigger,
} from '@angular/cdk/menu';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  booleanAttribute,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { LocaleService } from '../../core/i18n/locale.service';
import { ThemePreference, ThemeService } from '../../core/theme/theme.service';
import { Loading } from '../loading/loading';

/** Who is signed in, as the menu shows them; null fields while unknown. */
export interface MenuAccount {
  readonly name: string | null;
  readonly email: string | null;
}

/**
 * Up to two letters for an avatar: the first and last word's first letters, or the first letter
 * of a single word (an email's local part).
 */
export function initials(name: string | null): string {
  const words = (name ?? '')
    .split('@')[0]
    .split(/\s+/)
    .filter((word) => word.length > 0);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return picked
    .map((word) => [...word][0])
    .join('')
    .toLocaleUpperCase();
}

/**
 * Listens to clicks on the host before the CDK does: in the capture phase, on the element itself,
 * so `stopImmediatePropagation()` keeps them from the CDK's own handlers.
 */
function onClickFirst(listener: (event: Event) => void): void {
  const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  element.addEventListener('click', listener, { capture: true });
  inject(DestroyRef).onDestroy(() =>
    element.removeEventListener('click', listener, { capture: true }),
  );
}

/**
 * A click on a submenu's item opens the submenu but never closes it, as in Angular Material.
 * The CDK toggles it, so a mouse that has opened it by hovering would close it with the click.
 */
@Directive({ selector: '[duloSubmenuStaysOpen]' })
export class SubmenuStaysOpen {
  constructor() {
    const trigger = inject(CdkMenuTrigger);
    onClickFirst((event) => {
      if (trigger.isOpen()) {
        event.stopImmediatePropagation();
      }
    });
  }
}

/**
 * The item does its job and the menu stays open, so its effect can be seen and changed again
 * (the theme). The CDK closes menus on a click; this triggers the item as its Space key does.
 */
@Directive({ selector: '[duloKeepsMenuOpen]' })
export class KeepsMenuOpen {
  constructor() {
    const item = inject(CdkMenuItem);
    onClickFirst((event) => {
      event.stopImmediatePropagation();
      if (!item.disabled) {
        item.trigger({ keepOpen: true });
      }
    });
  }
}

/**
 * The menu at the top right of every page. Its button is the account: the avatar and, on wide
 * screens, the name, or a placeholder and "Not signed in" without an `account`. The menu starts
 * with who that is in full (the button may cut the name short), a link to their account page
 * when the page gives one (`accountLink`), then the theme (three icons in a row) and the language
 * (a submenu), and with an account Sign out. What signing out means is the
 * page's: it handles `signOut` and passes `busy` while it runs.
 */
@Component({
  selector: 'dulo-user-menu',
  imports: [
    CdkMenu,
    CdkMenuGroup,
    CdkMenuItem,
    CdkMenuItemRadio,
    CdkMenuTrigger,
    KeepsMenuOpen,
    Loading,
    NgTemplateOutlet,
    RouterLink,
    SubmenuStaysOpen,
    TranslocoPipe,
  ],
  templateUrl: './user-menu.html',
  styleUrl: './user-menu.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserMenu {
  private readonly transloco = inject(TranslocoService);
  protected readonly theme = inject(ThemeService);
  protected readonly locale = inject(LocaleService);

  /** The signed-in user; null on pages without one. */
  readonly account = input<MenuAccount | null>(null);
  /** Where the account's own page is, for the name and email at the top; null: no link. */
  readonly accountLink = input<string | null>(null);
  /** The account is still loading: its button shows a blurred placeholder. */
  readonly loading = input(false, { transform: booleanAttribute });
  /** Signing out is under way: the button is disabled. */
  readonly busy = input(false, { transform: booleanAttribute });
  readonly signOut = output();

  protected readonly themes: readonly { readonly id: ThemePreference }[] = [
    { id: 'system' },
    { id: 'light' },
    { id: 'dark' },
  ];
  /** Below the button, its right edges aligned; above it when there's no room below. */
  protected readonly positions: ConnectedPosition[] = [
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 4 },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -4 },
  ];
  /**
   * The languages beside the menu, on its left first: the menu sits at the window's right edge.
   * Below the Language item when neither side has room (phones).
   */
  protected readonly submenuPositions: ConnectedPosition[] = [
    { originX: 'start', originY: 'top', overlayX: 'end', overlayY: 'top', offsetX: -4 },
    { originX: 'end', originY: 'top', overlayX: 'start', overlayY: 'top', offsetX: 4 },
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 4 },
  ];

  protected readonly language = computed(
    () =>
      this.locale.languages.find((language) => language.id === this.locale.active()) ??
      this.locale.languages[0],
  );
  /**
   * The name on the button: the user's, a placeholder while loading, "Account" when it isn't
   * known, and "Not signed in" without an account.
   */
  protected readonly name = computed(() => {
    this.locale.active();
    const account = this.account();
    if (!account) {
      return this.transloco.translate('userMenu.signedOut');
    }
    return (
      account.name ??
      this.transloco.translate(this.loading() ? 'placeholder.name' : 'userMenu.label')
    );
  });
  protected readonly initials = computed(() => initials(this.name()));
  /** The button's accessible name: the name and email in full, also when the name is hidden. */
  protected readonly label = computed(() => {
    const email = this.email();
    return email ? `${this.name()}, ${email}` : this.name();
  });
  /** The email under the name, when the name isn't already the email. */
  protected readonly email = computed(() => {
    const account = this.account();
    return account?.email && account.email !== account.name ? account.email : null;
  });
}
