import { DOCUMENT, InjectionToken, inject } from '@angular/core';

/** The browser's `fetch`, as a token so tests can replace requests made outside `HttpClient`. */
export const BROWSER_FETCH = new InjectionToken<typeof fetch>('BROWSER_FETCH', {
  providedIn: 'root',
  factory: () => {
    const window = inject(DOCUMENT).defaultView;
    if (!window?.fetch) {
      throw new Error('No browser fetch');
    }
    return window.fetch.bind(window);
  },
});
