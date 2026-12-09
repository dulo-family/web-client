import { GenealogicalDate, PartialDate } from './records';

/** Turns a key and its values into a message in the active language. */
export type Translate = (key: string, params?: Record<string, unknown>) => string;

/**
 * A date of which only some parts may be known, in the given language: "1890", "May 1890",
 * "May 3, 1890" ("1890 г.", "май 1890 г.", "3 май 1890 г." in Bulgarian).
 */
export function partialDate(date: PartialDate, language: string): string {
  const moment = new Date(0);
  // setUTCFullYear, because Date.UTC reads the years 0 to 99 as 1900 to 1999.
  moment.setUTCFullYear(date.year, (date.month ?? 1) - 1, date.day ?? 1);
  const options: Intl.DateTimeFormatOptions = { year: 'numeric', timeZone: 'UTC' };
  if (date.month) {
    options.month = 'long';
    if (date.day) {
      options.day = 'numeric';
    }
  }
  return new Intl.DateTimeFormat(language, options).format(moment);
}

/**
 * A genealogical date as it's read in the given language: "about May 1890", "between 1890 and
 * 1895" (`records.date.<modifier>`). A date known only as the source gives it is that text. Null
 * for a date without either.
 */
export function genealogicalDate(
  date: GenealogicalDate,
  language: string,
  translate: Translate,
): string | null {
  if (!date.start) {
    return date.text?.trim() || null;
  }
  const start = partialDate(date.start, language);
  switch (date.modifier) {
    case 'exact':
      return start;
    case 'between':
      return date.end
        ? translate('records.date.between', { start, end: partialDate(date.end, language) })
        : translate('records.date.after', { date: start });
    default:
      return translate(`records.date.${date.modifier}`, { date: start });
  }
}
