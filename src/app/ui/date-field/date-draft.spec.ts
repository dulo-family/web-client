import {
  DateDraft,
  blankDate,
  dateDraftOf,
  dateEmpty,
  dateProblems,
  dateValue,
  daysInMonth,
  sameDate,
} from './date-draft';

const parts = (year = '', month = '', day = '') => ({ year, month, day });
const draft = (change: Partial<DateDraft>): DateDraft => ({ ...blankDate(), ...change });
const codes = (date: DateDraft) => dateProblems(date).map((problem) => problem.code);

describe('date drafts', () => {
  it('reads the parts as the API takes them, the source’s words beside them', () => {
    expect(dateValue(draft({ start: parts('1912', '6', '12'), text: ' 12 juin 1912 ' }))).toEqual({
      modifier: 'exact',
      start: { year: 1912, month: 6, day: 12 },
      end: null,
      text: '12 juin 1912',
    });
    expect(dateValue(draft({ mode: 'about', start: parts('1890') }))).toEqual({
      modifier: 'about',
      start: { year: 1890, month: null, day: null },
      end: null,
      text: null,
    });
    expect(
      dateValue(draft({ mode: 'between', start: parts('1890', '5'), end: parts('1891', '2') })),
    ).toEqual({
      modifier: 'between',
      start: { year: 1890, month: 5, day: null },
      end: { year: 1891, month: 2, day: null },
      text: null,
    });
  });

  it('keeps a date only as written: exact, without a start', () => {
    const words = draft({ mode: 'text', start: parts('1890'), text: 'the winter after the flood' });
    expect(dateValue(words)).toEqual({
      modifier: 'exact',
      start: null,
      end: null,
      text: 'the winter after the flood',
    });
    expect(dateProblems(words)).toEqual([]);
    expect(dateDraftOf(dateValue(words))).toEqual(
      draft({ mode: 'text', text: 'the winter after the flood' }),
    );
  });

  it('has no date and no problems while empty', () => {
    expect(dateValue(blankDate())).toBeNull();
    expect(dateProblems(blankDate())).toEqual([]);
    expect(dateEmpty(draft({ mode: 'between' }))).toBe(true);
    expect(dateEmpty(draft({ text: ' ' }))).toBe(true);
    expect(dateEmpty(draft({ start: parts('', '3') }))).toBe(false);
  });

  it('says what is missing, marked so it waits for a save', () => {
    expect(dateProblems(draft({ start: parts('', '5') }))).toEqual([
      { code: 'yearMissing', field: 'startYear', missing: true },
    ]);
    expect(dateProblems(draft({ mode: 'between', start: parts('1890') }))).toEqual([
      { code: 'endYearMissing', field: 'endYear', missing: true },
    ]);
  });

  it('says at once what is wrong with what is typed', () => {
    expect(codes(draft({ start: parts('0') }))).toEqual(['yearRange']);
    expect(codes(draft({ start: parts('12345') }))).toEqual(['yearRange']);
    // The events of a family tree have happened: no year after this one.
    const thisYear = new Date().getFullYear();
    expect(codes(draft({ start: parts(String(thisYear)) }))).toEqual([]);
    expect(dateProblems(draft({ start: parts(String(thisYear + 1)) }))).toEqual([
      {
        code: 'yearRange',
        field: 'startYear',
        missing: false,
        params: { latest: String(thisYear) },
      },
    ]);
    expect(codes(draft({ start: parts('1890', '', '3') }))).toEqual(['dayWithoutMonth']);
    expect(dateProblems(draft({ start: parts('1891', '2', '29') }))).toEqual([
      {
        code: 'noSuchDay',
        field: 'startDay',
        missing: false,
        params: { year: 1891, month: 2, day: '29' },
      },
    ]);
    expect(codes(draft({ start: parts('1892', '2', '29') }))).toEqual([]);
    expect(
      codes(draft({ mode: 'between', start: parts('1891', '5'), end: parts('1891', '4', '30') })),
    ).toEqual(['endBeforeStart']);
    expect(codes(draft({ text: 'Michaelmas' }))).toEqual(['wordsWithoutYear']);
  });

  it('gives no date while something is wrong', () => {
    expect(dateValue(draft({ start: parts('1891', '2', '30') }))).toBeNull();
  });

  it('counts the days of a month, leap years and early years included', () => {
    expect(daysInMonth(1900, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(4, 2)).toBe(29);
    expect(daysInMonth(1890, 4)).toBe(30);
  });

  it('reads a saved date back into the form', () => {
    expect(
      dateDraftOf({
        modifier: 'between',
        start: { year: 1890 },
        end: { year: 1895, month: 3 },
        text: null,
      }),
    ).toEqual(draft({ mode: 'between', start: parts('1890'), end: parts('1895', '3') }));
    expect(dateDraftOf(null)).toEqual(blankDate());
  });

  it('compares dates as typed, every empty one the same', () => {
    expect(sameDate(blankDate(), draft({ mode: 'about' }))).toBe(true);
    expect(sameDate(draft({ start: parts('1890') }), draft({ start: parts(' 1890 ') }))).toBe(true);
    expect(sameDate(draft({ start: parts('1890') }), draft({ start: parts('189') }))).toBe(false);
    // The end only counts for "between".
    expect(
      sameDate(
        draft({ start: parts('1890'), end: parts('1899') }),
        draft({ start: parts('1890') }),
      ),
    ).toBe(true);
  });
});
