import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideI18nTesting } from '../../../testing/i18n';
import { SEARCH_DELAY } from '../../core/api/list-address';
import { PickerOption, PickerResults, RecordPicker } from './record-picker';

const LYON: PickerOption = { id: 'lyon', label: 'Lyon', detail: 'City · France' };
const LOYASSE: PickerOption = {
  id: 'loyasse',
  label: 'Cimetière de Loyasse',
  detail: 'Cemetery · Lyon, France',
  disabled: 'Lies in Fourvière, so it can’t hold it',
};
const LUCKNOW: PickerOption = { id: 'lucknow', label: 'Lucknow', detail: 'City · India' };

@Component({
  imports: [RecordPicker],
  template: `
    <dulo-record-picker
      label="Lies in"
      hint="The larger place"
      [error]="error()"
      [search]="search"
      [(value)]="value"
    />
    <button type="button" class="outside">Outside</button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly value = signal<PickerOption | null>(null);
  readonly error = signal<string | null>(null);
  readonly search = vi.fn<(text: string) => Promise<PickerResults>>();
}

describe('RecordPicker', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideI18nTesting(), { provide: SEARCH_DELAY, useValue: 0 }],
    });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    element = fixture.nativeElement;
    host.search.mockResolvedValue({ options: [LOYASSE, LUCKNOW, LYON], more: false });
    fixture.autoDetectChanges();
    document.body.append(element);
  });

  afterEach(() => {
    element.remove();
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  const field = () => element.querySelector<HTMLInputElement>('input[role="combobox"]')!;
  const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
  const labels = () =>
    options().map((option) => option.querySelector('.option-label')?.textContent);
  const status = () => document.querySelector('.status')?.textContent?.trim() ?? '';
  const active = () => document.getElementById(field().getAttribute('aria-activedescendant') ?? '');

  async function settled(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  function key(name: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    field().dispatchEvent(event);
    return event;
  }

  async function type(text: string): Promise<void> {
    field().value = text;
    field().dispatchEvent(new Event('input'));
    await settled();
  }

  it('lists records on opening, before any typing, as a combobox the field controls', async () => {
    expect(field().getAttribute('aria-expanded')).toBe('false');
    field().click();
    await settled();

    expect(host.search).toHaveBeenCalledWith('');
    expect(field().getAttribute('aria-expanded')).toBe('true');
    const list = document.getElementById(field().getAttribute('aria-controls')!)!;
    expect(list.getAttribute('role')).toBe('listbox');
    expect(labels()).toEqual(['Cimetière de Loyasse', 'Lucknow', 'Lyon']);
    // The field's hint, for screen readers too.
    expect(document.getElementById(field().getAttribute('aria-describedby')!)?.textContent).toBe(
      'The larger place',
    );
  });

  it('greys an option that can’t be chosen, with the reason, and won’t pick it', async () => {
    field().click();
    await settled();

    const loyasse = options()[0];
    expect(loyasse.getAttribute('aria-disabled')).toBe('true');
    expect(loyasse.textContent).toContain('Lies in Fourvière, so it can’t hold it');
    loyasse.click();
    await settled();
    expect(host.value()).toBeNull();
    expect(options()[1].textContent).toContain('City · India');
  });

  it('searches once typing stops, and says while it searches and when nothing matches', async () => {
    let answer!: (results: PickerResults) => void;
    host.search.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await type('ly');

    // Typing opens it with a search for the text only.
    expect(host.search.mock.calls).toEqual([['ly']]);
    expect(status()).toBe('Searching…');
    answer({ options: [], more: false });
    await settled();
    expect(status()).toBe('Nothing matches “ly”.');
  });

  it('says when there are more than it shows', async () => {
    host.search.mockResolvedValue({ options: [LYON], more: true });
    field().click();
    await settled();
    expect(status()).toBe('Showing the first 1. Type to search.');

    await type('l');
    expect(status()).toBe('Showing the first 1. Type more of the name to narrow it down.');
  });

  it('moves with the arrow keys past what can’t be chosen, and picks with Enter', async () => {
    key('ArrowDown');
    await settled();
    expect(field().getAttribute('aria-expanded')).toBe('true');
    expect(active()).toBeNull();

    key('ArrowDown');
    await settled();
    // Past Cimetière de Loyasse, which can't be chosen.
    expect(active()?.textContent).toContain('Lucknow');
    key('ArrowDown');
    await settled();
    expect(active()?.textContent).toContain('Lyon');
    key('ArrowDown');
    await settled();
    expect(active()?.textContent).toContain('Lucknow');
    key('ArrowUp');
    await settled();
    expect(active()?.textContent).toContain('Lyon');

    const enter = key('Enter');
    await settled();
    expect(enter.defaultPrevented).toBe(true);
    expect(host.value()).toEqual(LYON);
    expect(field().getAttribute('aria-expanded')).toBe('false');
    expect(field().value).toBe('Lyon');
    expect(document.activeElement).toBe(field());
  });

  it('keeps the value on Escape, Tab and a click outside; Escape goes no further', async () => {
    host.value.set(LYON);
    await settled();

    field().click();
    await type('luck');
    expect(field().value).toBe('luck');
    const escape = key('Escape');
    await settled();
    expect(escape.defaultPrevented).toBe(true);
    expect(field().getAttribute('aria-expanded')).toBe('false');
    expect(field().value).toBe('Lyon');

    field().click();
    await settled();
    key('Tab');
    await settled();
    expect(field().getAttribute('aria-expanded')).toBe('false');

    field().click();
    await settled();
    // A click in the field leaves it open; one outside closes it.
    field().click();
    await settled();
    expect(field().getAttribute('aria-expanded')).toBe('true');
    element.querySelector<HTMLButtonElement>('.outside')!.click();
    await settled();
    expect(field().getAttribute('aria-expanded')).toBe('false');
    expect(host.value()).toEqual(LYON);
  });

  it('picks with a click, marks the chosen option, and clears', async () => {
    field().click();
    await settled();
    options()[2].click();
    await settled();
    expect(host.value()).toEqual(LYON);

    field().click();
    await settled();
    expect(options()[2].getAttribute('aria-selected')).toBe('true');
    key('Escape');
    await settled();

    const clear = element.querySelector<HTMLButtonElement>('button.clear')!;
    expect(clear.getAttribute('aria-label')).toBe('Clear Lies in');
    clear.click();
    await settled();
    expect(host.value()).toBeNull();
    expect(field().value).toBe('');
    expect(document.activeElement).toBe(field());
  });

  it('shows an error on the field', async () => {
    host.error.set('A region can’t lie in a city.');
    await settled();

    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(element.querySelector('.box')!.classList).toContain('invalid');
    const described = field()
      .getAttribute('aria-describedby')!
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent);
    expect(described).toEqual(['A region can’t lie in a city.', 'The larger place']);
  });

  it('says why a search failed', async () => {
    host.search.mockRejectedValue(new Error('offline'));
    field().click();
    await settled();

    expect(labels()).toEqual([]);
    expect(status()).not.toBe('');
  });
});
