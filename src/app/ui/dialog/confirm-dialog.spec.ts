import { TestBed } from '@angular/core/testing';
import { provideI18nTesting } from '../../../testing/i18n';
import { LoadingIndicator } from '../../core/loading/loading-indicator';
import { ConfirmDialog } from './confirm-dialog';

const OPTIONS = {
  title: 'Discard?',
  message: 'Your changes are lost.',
  confirm: 'Discard',
  cancel: 'Keep editing',
};

describe('ConfirmDialog', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideI18nTesting()] }));
  afterEach(() => document.querySelector('.cdk-overlay-container')?.replaceChildren());

  async function open(): Promise<{ answer: Promise<boolean>; panel: HTMLElement }> {
    const answer = TestBed.inject(ConfirmDialog).confirm(OPTIONS);
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    return { answer, panel: document.querySelector<HTMLElement>('.dulo-dialog')! };
  }

  const button = (panel: HTMLElement, text: string) =>
    [...panel.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;

  it('is an alert dialog named by its title, with the focus on staying', async () => {
    const { panel } = await open();
    const dialog = document.querySelector('[role="alertdialog"]')!;

    expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toBe(
      'Discard?',
    );
    expect(document.getElementById(dialog.getAttribute('aria-describedby')!)?.textContent).toBe(
      'Your changes are lost.',
    );
    expect(document.activeElement).toBe(button(panel, 'Keep editing'));
  });

  it('answers true to the confirm button and hides the loading bar meanwhile', async () => {
    const loading = TestBed.inject(LoadingIndicator);
    const { answer, panel } = await open();
    expect(loading.hidden()).toBe(true);

    button(panel, 'Discard').click();

    await expect(answer).resolves.toBe(true);
    expect(loading.hidden()).toBe(false);
  });

  it('answers false to the cancel button and to Escape', async () => {
    const first = await open();
    button(first.panel, 'Keep editing').click();
    await expect(first.answer).resolves.toBe(false);

    const second = await open();
    // The CDK reads keyCode, which a KeyboardEvent made in a test doesn't set.
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    Object.defineProperty(escape, 'keyCode', { value: 27 });
    second.panel.dispatchEvent(escape);
    await expect(second.answer).resolves.toBe(false);
  });

  it('lists the items between the title and the message, and makes a destructive answer red', async () => {
    const answer = TestBed.inject(ConfirmDialog).confirm({
      ...OPTIONS,
      items: [
        { text: 'Partner in the family with François Dubois' },
        { text: 'Birth, about 1890 (main person)' },
      ],
      danger: true,
    });
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    const panel = document.querySelector<HTMLElement>('.dulo-dialog')!;

    expect(
      [...panel.querySelectorAll('.item-list li')].map((li) => li.textContent?.trim()),
    ).toEqual(['Partner in the family with François Dubois', 'Birth, about 1890 (main person)']);
    expect(button(panel, 'Discard').classList).toContain('button--danger-filled');
    button(panel, 'Keep editing').click();
    await expect(answer).resolves.toBe(false);
  });

  it('lists the first five items, and the rest in the same list on "And 2 more"', async () => {
    const items = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'].map((text) => ({ text }));
    const answer = TestBed.inject(ConfirmDialog).confirm({ ...OPTIONS, items });
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    const panel = document.querySelector<HTMLElement>('.dulo-dialog')!;
    const shown = () => [...panel.querySelectorAll('.item-list li')].map((li) => li.textContent);

    expect(shown()).toEqual(['One', 'Two', 'Three', 'Four', 'Five']);
    const more = button(panel, 'And 2 more');
    expect(more.getAttribute('aria-expanded')).toBe('false');

    more.click();
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));

    expect(shown()).toEqual(['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven']);
    expect(button(panel, 'And 2 more')).toBeUndefined();
    // The focus goes to the first item that was hidden, rather than to the page.
    expect(document.activeElement?.textContent).toBe('Six');
    button(panel, 'Keep editing').click();
    await expect(answer).resolves.toBe(false);
  });

  it('links an item to its page in a new tab, and says so to screen readers', async () => {
    const answer = TestBed.inject(ConfirmDialog).confirm({
      ...OPTIONS,
      items: [
        { text: 'Lyon (lies in it)', href: '/places/p-lyon' },
        { text: 'An event you can’t view', href: null },
      ],
    });
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    const panel = document.querySelector<HTMLElement>('.dulo-dialog')!;

    const links = panel.querySelectorAll<HTMLAnchorElement>('.item-list a');
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('/places/p-lyon');
    expect(links[0].target).toBe('_blank');
    // Nothing to break the line at between the text and the icon, which comes after a word joiner.
    expect(links[0].firstChild?.textContent).toBe('Lyon (lies in it)');
    expect(links[0].querySelector('.new-tab')?.firstChild?.textContent).toBe('\u2060');
    expect(links[0].rel).toBe('noopener');
    expect(links[0].textContent?.replace('\u2060', '').replace(/\s+/g, ' ').trim()).toBe(
      'Lyon (lies in it) (opens in a new tab)',
    );
    button(panel, 'Keep editing').click();
    await expect(answer).resolves.toBe(false);
  });
});
