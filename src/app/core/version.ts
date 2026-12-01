import { InjectionToken } from '@angular/core';

/**
 * Replaced at build time by the image build: `ng build --define "DULO_VERSION='0.3.0'"` (the
 * Dockerfile's `ARG VERSION`, which `release.yml` sets). Not defined in development or tests.
 */
declare const DULO_VERSION: string | undefined;

/** The web client's version: the release it was built for, or `dev`. */
export const CLIENT_VERSION = new InjectionToken<string>('CLIENT_VERSION', {
  providedIn: 'root',
  factory: () => (typeof DULO_VERSION === 'string' && DULO_VERSION ? DULO_VERSION : 'dev'),
});

/** Whether a version is a release (`1.2.3`), so its repository has a `v1.2.3` tag. */
export function isRelease(version: string): boolean {
  return /^\d+\.\d+\.\d+$/.test(version);
}
