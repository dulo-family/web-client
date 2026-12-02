import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideI18nTesting } from '../../../../testing/i18n';
import { LevelLadder, LevelOption } from './level-ladder';

const option = (value: string, fields: Partial<LevelOption> = {}): LevelOption => ({
  value,
  label: value.toUpperCase(),
  description: `What ${value} adds`,
  disabled: false,
  fromProvider: false,
  ...fields,
});

@Component({
  imports: [LevelLadder],
  template: `<span id="label">Level</span>
    <dulo-level-ladder
      [options]="options()"
      [(value)]="value"
      [disabled]="disabled()"
      labelledBy="label"
    />`,
})
class Host {
  readonly options = signal<LevelOption[]>([
    option('low', { disabled: true }),
    option('mid', { fromProvider: true }),
    option('high'),
    option('top'),
  ]);
  readonly value = signal<string | null>('high');
  readonly disabled = signal(false);
}

describe('LevelLadder', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideI18nTesting()] }));

  async function create() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return { fixture, host: fixture.componentInstance, element };
  }

  const radios = (element: HTMLElement) => [
    ...element.querySelectorAll<HTMLButtonElement>('[role="radio"]'),
  ];
  const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();
  /** A key pressed on the level Tab stops at, which has the focus while moving through them. */
  const key = (element: HTMLElement, name: string) =>
    element
      .querySelector('[role="radio"][tabindex="0"]')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));

  it('is a named radio group with the highest level at the top', async () => {
    const { element } = await create();

    expect(element.querySelector('[role="radiogroup"]')?.getAttribute('aria-labelledby')).toBe(
      'label',
    );
    expect(radios(element).map((radio) => text(radio.querySelector('.label')))).toEqual([
      'TOP',
      'HIGH',
      'MID',
      'LOW',
    ]);
    expect(radios(element).map((radio) => radio.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
      'false',
      'false',
    ]);
    expect(radios(element).map((radio) => radio.tabIndex)).toEqual([-1, 0, -1, -1]);
    expect(radios(element)[3].disabled).toBe(true);
    // Each level adds to the one below it, but the lowest.
    expect(radios(element).map((radio) => text(radio.querySelector('.description')))).toEqual([
      '+ What top adds',
      '+ What high adds',
      '+ What mid adds',
      'What low adds',
    ]);
    expect(element.querySelector('.plus')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('marks the identity provider’s level and the levels included in the chosen one', async () => {
    const { element } = await create();

    expect(radios(element).map((radio) => text(radio.querySelector('.tag')) ?? null)).toEqual([
      null,
      null,
      'From the identity provider',
      'Included',
    ]);
    // The rail is filled up to the chosen level.
    expect(
      [...element.querySelectorAll('.dot')].map((dot) => dot.classList.contains('filled')),
    ).toEqual([false, true, true, true]);
  });

  it('picks a level on click', async () => {
    const { fixture, host, element } = await create();

    radios(element)[0].click();
    await fixture.whenStable();

    expect(host.value()).toBe('top');
    expect(radios(element)[0].getAttribute('aria-checked')).toBe('true');
    expect(text(radios(element)[1].querySelector('.tag'))).toBe('Included');
  });

  it('moves between the enabled levels with the arrow keys, Home and End', async () => {
    const { fixture, host, element } = await create();

    key(element, 'ArrowUp');
    expect(host.value()).toBe('top');
    await fixture.whenStable();
    expect(document.activeElement).toBe(radios(element)[0]);

    key(element, 'ArrowDown');
    expect(host.value()).toBe('high');
    await fixture.whenStable();
    key(element, 'End');
    expect(host.value()).toBe('mid');
    await fixture.whenStable();
    key(element, 'ArrowDown');
    expect(host.value()).toBe('mid');
    await fixture.whenStable();
    key(element, 'Home');
    expect(host.value()).toBe('top');
  });

  it('can be disabled as a whole', async () => {
    const { fixture, host, element } = await create();
    host.disabled.set(true);
    await fixture.whenStable();

    expect(radios(element).every((radio) => radio.disabled)).toBe(true);
    key(element, 'ArrowUp');
    expect(host.value()).toBe('high');
  });
});
