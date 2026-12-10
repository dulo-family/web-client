import {
  DATE_TEXT_MAX_LENGTH,
  DateModifier,
  GenealogicalDate,
  PartialDate,
  YEAR_MIN,
} from '../../core/records/records';

/**
 * The latest year a date may have: this year. The server takes years up to 9999, but the events
 * of a family tree have happened.
 */
export function latestYear(): number {
  return new Date().getFullYear();
}

/**
 * How exact a date is, as the date field offers it: the server's modifiers, and `text` for a date
 * the source gives only in words (saved as `exact` without a start).
 */
export type DateMode = DateModifier | 'text';

/** One end of a date as typed: digits for the year and the day, `1` to `12` for the month. */
export interface DatePartsDraft {
  readonly year: string;
  readonly month: string;
  readonly day: string;
}

/** What the date field holds: every part as typed, so a half-typed date stays as it is. */
export interface DateDraft {
  readonly mode: DateMode;
  readonly start: DatePartsDraft;
  /** The end of a date between two dates; kept while another mode is tried. */
  readonly end: DatePartsDraft;
  /** The date as the source writes it; for `text`, the date itself. */
  readonly text: string;
}

/** Which part of the date a problem is about, so the field can mark it. */
export type DateField = 'startYear' | 'startMonth' | 'startDay' | 'endYear' | 'endMonth' | 'endDay';

/**
 * What is wrong with a date (`dateField.problem.<code>`). `missing` problems are about something
 * not entered yet, shown once a save was tried; the others at once.
 */
export interface DateProblem {
  readonly code:
    | 'yearMissing'
    | 'endYearMissing'
    | 'yearRange'
    | 'dayWithoutMonth'
    | 'noSuchDay'
    | 'endBeforeStart'
    | 'wordsWithoutYear';
  readonly field: DateField | 'text';
  readonly missing: boolean;
  /** For `noSuchDay`: the month and year that have no such day, and the day; for `yearRange`, the latest year. */
  readonly params?: Readonly<Record<string, string | number>>;
}

const BLANK_PARTS: DatePartsDraft = { year: '', month: '', day: '' };

export function blankDate(): DateDraft {
  return { mode: 'exact', start: BLANK_PARTS, end: BLANK_PARTS, text: '' };
}

function partsOf(date: PartialDate | null | undefined): DatePartsDraft {
  return date
    ? {
        year: String(date.year),
        month: date.month ? String(date.month) : '',
        day: date.day ? String(date.day) : '',
      }
    : BLANK_PARTS;
}

/** The form of a date as saved; a blank one for none. */
export function dateDraftOf(date: GenealogicalDate | null | undefined): DateDraft {
  if (!date) {
    return blankDate();
  }
  if (!date.start) {
    return { mode: 'text', start: BLANK_PARTS, end: BLANK_PARTS, text: date.text ?? '' };
  }
  return {
    mode: date.modifier,
    start: partsOf(date.start),
    end: partsOf(date.modifier === 'between' ? date.end : null),
    text: date.text ?? '',
  };
}

/** How many days the month has, leap years included (a year from 1 to 9999). */
export function daysInMonth(year: number, month: number): number {
  const date = new Date(0);
  // setUTCFullYear, because Date.UTC reads the years 0 to 99 as 1900 to 1999.
  date.setUTCFullYear(year, month, 0);
  return date.getUTCDate();
}

function blank(parts: DatePartsDraft): boolean {
  return !parts.year.trim() && !parts.month && !parts.day.trim();
}

/** Whether nothing is entered: the event then has no date. */
export function dateEmpty(draft: DateDraft): boolean {
  if (draft.mode === 'text') {
    return !draft.text.trim();
  }
  return blank(draft.start) && (draft.mode !== 'between' || blank(draft.end)) && !draft.text.trim();
}

/** One end read as a date, with what is wrong with it. */
function readParts(
  parts: DatePartsDraft,
  end: boolean,
): { readonly date: PartialDate | null; readonly problems: readonly DateProblem[] } {
  const field = (name: 'Year' | 'Month' | 'Day'): DateField =>
    `${end ? 'end' : 'start'}${name}` as DateField;
  const yearText = parts.year.trim();
  const dayText = parts.day.trim();
  if (!yearText) {
    return {
      date: null,
      problems: [
        { code: end ? 'endYearMissing' : 'yearMissing', field: field('Year'), missing: true },
      ],
    };
  }
  const year = /^\d{1,4}$/.test(yearText) ? Number(yearText) : NaN;
  if (!(year >= YEAR_MIN && year <= latestYear())) {
    return {
      date: null,
      problems: [
        {
          code: 'yearRange',
          field: field('Year'),
          missing: false,
          params: { latest: String(latestYear()) },
        },
      ],
    };
  }
  const month = parts.month ? Number(parts.month) : null;
  if (!dayText) {
    return { date: { year, month, day: null }, problems: [] };
  }
  if (month === null) {
    return {
      date: null,
      problems: [{ code: 'dayWithoutMonth', field: field('Month'), missing: false }],
    };
  }
  const day = /^\d{1,2}$/.test(dayText) ? Number(dayText) : NaN;
  if (!(day >= 1 && day <= daysInMonth(year, month))) {
    return {
      date: null,
      problems: [
        {
          code: 'noSuchDay',
          field: field('Day'),
          missing: false,
          params: { year, month, day: dayText },
        },
      ],
    };
  }
  return { date: { year, month, day }, problems: [] };
}

/** Year, month and day as one number that sorts like the server's sort key: `yyyymmdd`. */
function sortKey(date: PartialDate): number {
  return date.year * 10_000 + (date.month ?? 0) * 100 + (date.day ?? 0);
}

/** The date as the API takes it, and what is wrong with it; the date is null when anything is. */
function read(draft: DateDraft): {
  readonly date: GenealogicalDate | null;
  readonly problems: readonly DateProblem[];
} {
  const text = draft.text.trim().slice(0, DATE_TEXT_MAX_LENGTH) || null;
  if (draft.mode === 'text') {
    return {
      date: text ? { modifier: 'exact', start: null, end: null, text } : null,
      problems: [],
    };
  }
  if (blank(draft.start) && (draft.mode !== 'between' || blank(draft.end))) {
    return {
      date: null,
      problems: text ? [{ code: 'wordsWithoutYear', field: 'startYear', missing: false }] : [],
    };
  }
  const start = readParts(draft.start, false);
  if (draft.mode !== 'between') {
    return {
      date: start.date ? { modifier: draft.mode, start: start.date, end: null, text } : null,
      problems: start.problems,
    };
  }
  const end = readParts(draft.end, true);
  const problems = [...start.problems, ...end.problems];
  if (start.date && end.date && sortKey(end.date) < sortKey(start.date)) {
    problems.push({ code: 'endBeforeStart', field: 'endYear', missing: false });
  }
  return {
    date:
      problems.length === 0 && start.date && end.date
        ? { modifier: 'between', start: start.date, end: end.date, text }
        : null,
    problems,
  };
}

/** What is wrong with the date; none for a valid date or an empty one. */
export function dateProblems(draft: DateDraft): readonly DateProblem[] {
  return read(draft).problems;
}

/** The date the API takes: null for no date, and for a date with problems (check them first). */
export function dateValue(draft: DateDraft): GenealogicalDate | null {
  return read(draft).date;
}

/**
 * Whether two drafts hold the same date as typed, so a half-typed change still counts as one; all
 * empty drafts are the same (no date), whatever their mode.
 */
export function sameDate(a: DateDraft, b: DateDraft): boolean {
  const key = (draft: DateDraft) =>
    dateEmpty(draft)
      ? ''
      : JSON.stringify([
          draft.mode,
          draft.start.year.trim(),
          draft.start.month,
          draft.start.day.trim(),
          draft.mode === 'between'
            ? [draft.end.year.trim(), draft.end.month, draft.end.day.trim()]
            : null,
          draft.text.trim(),
        ]);
  return key(a) === key(b);
}
