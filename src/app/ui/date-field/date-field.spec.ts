import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideI18nTesting } from '../../../testing/i18n';
import { DateDraft, blankDate } from './date-draft';
import { DateField } from './date-field';

@Component({
  imports: [DateField],
  template: `<dulo-date-field [attempted]="attempted()" [(value)]="value" />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly value = signal<DateDraft>(blankDate());
  readonly attempted = signal(false);
}

const THIS_YEAR = new Date().getFullYear();

describe('DateField', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideI18nTesting()] });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    element = fixture.nativeElement;
    fixture.autoDetectChanges();
    document.body.append(element);
  });

  afterEach(() => {
    element.remove();
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  const text = (selector: string) =>
    element.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
  const parts = () => [...element.querySelectorAll<HTMLInputElement>('dulo-date-part input')];
  const options = () =>
    [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent?.trim());
  const status = () => document.querySelector('.status')?.textContent?.trim() ?? '';

  async function settled(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  async function type(field: HTMLInputElement, value: string): Promise<void> {
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await settled();
  }

  function key(field: HTMLInputElement, name: string): void {
    field.dispatchEvent(
      new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
    );
  }

  it('shows the year, the month and the day, and how the date reads', async () => {
    const [year, month, day] = parts();
    expect(parts().map((part) => part.placeholder)).toEqual(['—', '—', '—']);
    await type(year, '1912');
    await type(month, 'jun');
    key(month, 'Enter');
    await type(day, '12');
    key(day, 'Tab');
    await settled();

    expect(host.value()).toEqual({
      mode: 'exact',
      start: { year: '1912', month: '6', day: '12' },
      end: { year: '', month: '', day: '' },
      text: '',
    });
    expect(month.value).toBe('June');
    expect(text('.shown')).toBe('Shown as June 12, 1912');
  });

  it('lists the years that start with the digits typed, newest first, none after this year', async () => {
    const [year] = parts();
    year.dispatchEvent(new MouseEvent('click'));
    await settled();
    expect(options()).toEqual([]);
    expect(status()).toBe('Type the first digits of the year: 18 lists 1899 down to 1800.');

    await type(year, '2');
    expect(options()[0]).toBe(String(THIS_YEAR));
    await type(year, '18');
    expect(options().slice(0, 3)).toEqual(['1899', '1898', '1897']);
    // 1899 to 1800, then 189 to 180, and 18.
    expect(options()).toHaveLength(111);
    await type(year, '189');
    expect(options()).toEqual([
      '1899',
      '1898',
      '1897',
      '1896',
      '1895',
      '1894',
      '1893',
      '1892',
      '1891',
      '1890',
      '189',
    ]);

    await type(year, '6810');
    expect(options()).toEqual([]);
    expect(status()).toBe(`No year from 1 to ${THIS_YEAR} starts with “6810”.`);
    key(year, 'Escape');
    await settled();
    expect(text('.errors')).toBe(`Enter a year from 1 to ${THIS_YEAR}.`);
  });

  it('lists the end’s years from the start’s on', async () => {
    host.value.set({
      ...blankDate(),
      mode: 'between',
      start: { year: '1893', month: '', day: '' },
    });
    await settled();
    const endYear = parts()[3];
    endYear.dispatchEvent(new MouseEvent('click'));
    await settled();
    expect(options()[0]).toBe('1893');
    expect(options().at(-1)).toBe(String(THIS_YEAR));

    await type(endYear, '189');
    expect(options()).toEqual(['1899', '1898', '1897', '1896', '1895', '1894', '1893']);
  });

  it('lists the days of the month chosen', async () => {
    host.value.set({ ...blankDate(), start: { year: '1891', month: '2', day: '' } });
    await settled();
    const day = parts()[2];
    day.dispatchEvent(new MouseEvent('click'));
    await settled();
    expect(options()).toHaveLength(28);
    await type(day, '2');
    expect(options()).toEqual(['2', '20', '21', '22', '23', '24', '25', '26', '27', '28']);
  });

  it('says what is wrong at once, and what is missing after a save was tried', async () => {
    host.value.set({ ...blankDate(), start: { year: '1891', month: '2', day: '29' } });
    await settled();
    expect(text('.errors')).toBe('February 1891 has no day 29.');
    expect(element.querySelector('.shown')).toBeNull();
    expect(parts()[2].getAttribute('aria-invalid')).toBe('true');

    host.value.set({ ...blankDate(), start: { year: '', month: '5', day: '' } });
    await settled();
    expect(element.querySelector('.errors')).toBeNull();
    host.attempted.set(true);
    await settled();
    expect(text('.errors')).toBe('Enter the year.');
  });

  it('keeps a date only as written, without its parts', async () => {
    host.value.set({ ...blankDate(), mode: 'text', text: 'The winter after the great flood' });
    await settled();
    expect(parts()).toHaveLength(0);
    expect(text('dulo-input-field label')).toBe('The date in words');
    expect(text('.shown')).toBe('Shown as The winter after the great flood');
    expect(status()).toBeFalsy();
  });
});
