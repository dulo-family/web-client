/**
 * The page part of an app URL: its path, without the query and the fragment. A navigation that
 * keeps it, such as a list's filters changing in the query, stays on the same page.
 */
export function pagePath(url: string): string {
  return url.split(/[?#]/, 1)[0];
}
