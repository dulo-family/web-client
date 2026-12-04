import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideI18nTesting } from '../../../testing/i18n';
import { LocaleService } from '../../core/i18n/locale.service';
import { ThemeService } from '../../core/theme/theme.service';
import { MenuAccount, UserMenu, initials } from './user-menu';

describe('initials', () => {
  it('takes the first and last word’s first letters, or one letter', () => {
    expect(initials('Ada King Lovelace')).toBe('AL');
    expect(initials('ада')).toBe('А');
    expect(initials('ada.lovelace@example.com')).toBe('A');
    expect(initials(null)).toBe('');
  });
});

@Component({ template: '<p>account</p>' })
class AccountPage {}

@Component({
  imports: [UserMenu],
  template: `
    <dulo-user-menu
      [account]="account()"
      [accountLink]="accountLink()"
      [loading]="loading()"
      [busy]="busy()"
      (signOut)="signedOut = signedOut + 1"
    />
  `,
})
class Host {
  readonly account = signal<MenuAccount | null>(null);
  readonly accountLink = signal<string | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  signedOut = 0;
}

describe('UserMenu', () => {
  let fixture: ComponentFixture<Host>;
  let host: HTMLElement;

  beforeEach(async () => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
    TestBed.configureTestingModule({
      providers: [
        provideI18nTesting(),
        provideRouter([{ path: 'account', component: AccountPage }]),
      ],
    });
    fixture = TestBed.createComponent(Host);
    host = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => document.querySelector('.cdk-overlay-container')?.replaceChildren());

  const trigger = () => host.querySelector<HTMLButtonElement>('button')!;
  const menus = () => [...document.querySelectorAll<HTMLElement>('[role=menu]')];
  const menu = () => menus()[0] ?? null;
  const items = (inMenu = menu()) => [
    ...(inMenu?.querySelectorAll<HTMLButtonElement>('button') ?? []),
  ];
  const item = (text: string, inMenu = menu()) =>
    items(inMenu).find(
      (button) => (button.getAttribute('aria-label') ?? button.textContent?.trim()) === text,
    )!;

  async function openMenu(): Promise<void> {
    trigger().click();
    await fixture.whenStable();
  }

  async function signIn(account: MenuAccount): Promise<void> {
    fixture.componentInstance.account.set(account);
    await fixture.whenStable();
  }

  it('shows nobody signed in, and switches theme and language', async () => {
    expect(host.querySelector('.avatar.empty')).not.toBeNull();
    expect(host.querySelector('.name')?.textContent).toBe('Not signed in');
    expect(trigger().getAttribute('aria-label')).toBe('Not signed in');

    await openMenu();
    expect(menu()?.getAttribute('aria-label')).toBe('Settings');
    expect(menu()?.querySelector('.full-name')?.textContent).toBe('Not signed in');
    expect(menu()?.querySelector('.email')).toBeNull();
    const themes = menu()!.querySelector('[role=group]')!;
    expect(themes.getAttribute('aria-label')).toBe('Theme');
    expect(
      [...themes.querySelectorAll('[role=menuitemradio]')].map((radio) =>
        radio.getAttribute('aria-label'),
      ),
    ).toEqual(['System', 'Light', 'Dark']);
    expect(item('System').getAttribute('aria-checked')).toBe('true');
    expect(items().some((button) => button.textContent?.includes('Sign out'))).toBe(false);
    item('Dark').click();
    await fixture.whenStable();
    expect(TestBed.inject(ThemeService).preference()).toBe('dark');
    // The menu stays open, so the theme can be seen and changed again.
    expect(item('Dark').getAttribute('aria-checked')).toBe('true');
    expect(item('System').getAttribute('aria-checked')).toBe('false');

    const language = items().find((button) => button.textContent?.includes('Language'))!;
    expect(language.querySelector('.value')?.textContent).toBe('English');
    language.click();
    await fixture.whenStable();
    language.click();
    await fixture.whenStable();
    expect(menus().length).toBe(2);
    const languages = menus()[1];
    expect(languages.getAttribute('aria-label')).toBe('Language');
    expect(item('English', languages).getAttribute('aria-checked')).toBe('true');
    item('Български', languages).click();
    await fixture.whenStable();

    expect(TestBed.inject(LocaleService).active()).toBe('bg');
    expect(menus()).toEqual([]);
    expect(trigger().getAttribute('aria-label')).toBe('Не сте влезли');
  });

  it('shows the user, in full in the menu, and signs out', async () => {
    const name = 'Ada Augusta King, Countess of Lovelace';
    await signIn({ name, email: 'ada@example.com' });

    expect(host.querySelector('.avatar')?.textContent).toBe('AL');
    expect(host.querySelector('.name')?.textContent).toBe(name);
    expect(trigger().getAttribute('aria-label')).toBe(`${name}, ada@example.com`);

    expect(host.querySelector('.avatar.empty')).toBeNull();

    await openMenu();
    expect(menu()?.getAttribute('aria-label')).toBe('Account');
    expect(menu()?.querySelector('.full-name')?.textContent).toBe(name);
    expect(menu()?.querySelector('.email')?.textContent).toBe('ada@example.com');
    item('Sign out').click();
    await fixture.whenStable();

    expect(fixture.componentInstance.signedOut).toBe(1);
  });

  it('shows no email when the name is the email', async () => {
    await signIn({ name: 'ben@example.com', email: 'ben@example.com' });

    expect(trigger().getAttribute('aria-label')).toBe('ben@example.com');
    await openMenu();
    expect(menu()?.querySelector('.email')).toBeNull();
  });

  it('blurs a placeholder while the account loads, and says "Account" when it can’t', async () => {
    fixture.componentInstance.loading.set(true);
    await signIn({ name: null, email: null });
    const identity = host.querySelector('.identity')!;
    expect(identity.getAttribute('aria-busy')).toBe('true');
    expect(identity.textContent).toContain('Your Name');

    fixture.componentInstance.loading.set(false);
    await fixture.whenStable();
    expect(identity.hasAttribute('aria-busy')).toBe(false);
    expect(host.querySelector('.name')?.textContent).toBe('Account');
    await openMenu();
    expect(item('Sign out')).toBeDefined();
  });

  it('links the name and email to the account’s page when the page gives one', async () => {
    await signIn({ name: 'Ada', email: 'ada@example.com' });
    await openMenu();
    expect(menu()?.querySelector('a')).toBeNull();
    expect(menu()?.querySelector('.who')?.getAttribute('aria-hidden')).toBe('true');
    trigger().click();
    await fixture.whenStable();

    fixture.componentInstance.accountLink.set('/account');
    await openMenu();
    const link = menu()!.querySelector<HTMLAnchorElement>('a.who')!;
    expect(link.getAttribute('role')).toBe('menuitem');
    expect(link.getAttribute('href')).toBe('/account');
    expect(link.getAttribute('aria-label')).toBe('Your account, Ada');
    expect(link.querySelector('.full-name')?.textContent).toBe('Ada');
    expect(link.querySelector('.email')?.textContent).toBe('ada@example.com');

    link.click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/account');
    expect(menus()).toEqual([]);
  });

  it('links nothing without an account, or while it loads', async () => {
    fixture.componentInstance.accountLink.set('/account');
    await openMenu();
    expect(menu()?.querySelector('a')).toBeNull();
    trigger().click();
    await fixture.whenStable();

    fixture.componentInstance.loading.set(true);
    await signIn({ name: null, email: null });
    await openMenu();
    expect(menu()?.querySelector('a, .who')).toBeNull();
  });

  it('is disabled while signing out', async () => {
    await signIn({ name: 'Ada', email: null });
    fixture.componentInstance.busy.set(true);
    await fixture.whenStable();

    expect(trigger().disabled).toBe(true);
  });
});
