import { genealogicalDate, partialDate } from './dates';

/** Shows the key and its values, so the tests see what was asked for. */
const translate = (key: string, params?: Record<string, unknown>) =>
  `${key.replace('records.date.', '')}(${Object.values(params ?? {}).join('|')})`;

describe('partialDate', () => {
  it('shows only the parts that are known', () => {
    expect(partialDate({ year: 1890 }, 'en')).toBe('1890');
    expect(partialDate({ year: 1890, month: 5 }, 'en')).toBe('May 1890');
    expect(partialDate({ year: 1890, month: 5, day: 3 }, 'en')).toBe('May 3, 1890');
  });

  it('follows the language', () => {
    expect(partialDate({ year: 1890, month: 5 }, 'bg')).toBe('май 1890 г.');
    expect(partialDate({ year: 1890, month: 5, day: 3 }, 'bg')).toBe('3 май 1890 г.');
  });

  it('keeps years before 100 as they are', () => {
    expect(partialDate({ year: 45 }, 'en')).toBe('45');
  });
});

describe('genealogicalDate', () => {
  const start = { year: 1890, month: 5 };

  it('shows an exact date as it is', () => {
    expect(genealogicalDate({ modifier: 'exact', start }, 'en', translate)).toBe('May 1890');
  });

  it('puts the other modifiers around the date', () => {
    expect(genealogicalDate({ modifier: 'about', start }, 'en', translate)).toBe('about(May 1890)');
    expect(genealogicalDate({ modifier: 'before', start }, 'en', translate)).toBe(
      'before(May 1890)',
    );
    expect(
      genealogicalDate({ modifier: 'between', start, end: { year: 1895 } }, 'en', translate),
    ).toBe('between(May 1890|1895)');
  });

  it('shows the source text of a date without a start, and nothing without either', () => {
    expect(genealogicalDate({ modifier: 'exact', text: ' abt. 1890 ' }, 'en', translate)).toBe(
      'abt. 1890',
    );
    expect(genealogicalDate({ modifier: 'exact' }, 'en', translate)).toBeNull();
  });
});
