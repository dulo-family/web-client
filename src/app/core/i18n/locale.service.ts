import { DOCUMENT, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import { Observable, catchError, firstValueFrom, map, of, switchMap } from 'rxjs';
import { LANGUAGES, LanguageId, resolveLanguage } from './languages';

export const LANGUAGE_STORAGE_KEY = 'dulo.lang';

/** The active language: picks it at boot, switches and stores it, and keeps `<html lang>` in sync. */
@Injectable({ providedIn: 'root' })
export class LocaleService {
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);

  /**
   * Each language once its translations are loaded. Transloco reports a switch at once, before a
   * language's file has arrived the first time; texts made in code (`translate()` in a `computed`
   * that reads `active()`) would then come out in the fallback language and stay so, as nothing
   * asks them again when the file arrives. A file that fails to load still switches (to the
   * fallback texts), as Transloco does.
   */
  private readonly loaded$: Observable<string> = this.transloco.langChanges$.pipe(
    switchMap((lang) =>
      this.transloco.load(lang).pipe(
        map(() => lang),
        catchError(() => of(lang)),
      ),
    ),
  );

  readonly languages = LANGUAGES;
  /** The active language, once its translations are loaded: read it in `computed`s that translate. */
  readonly active = toSignal(this.loaded$, { initialValue: this.transloco.getActiveLang() });

  constructor() {
    this.loaded$.pipe(takeUntilDestroyed()).subscribe((lang) => {
      this.document.documentElement.lang = lang;
    });
  }

  /** Picks the start language and loads it, so the first screen renders translated. */
  async init(): Promise<void> {
    const browserLanguages = this.document.defaultView?.navigator.languages ?? [];
    const language = resolveLanguage(this.readStored(), browserLanguages);
    this.transloco.setActiveLang(language);
    await firstValueFrom(this.transloco.load(language));
  }

  set(language: LanguageId): void {
    this.transloco.setActiveLang(language);
    try {
      this.document.defaultView?.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // Storage can be blocked; the choice then lasts for the visit.
    }
  }

  private readStored(): string | null {
    try {
      return this.document.defaultView?.localStorage.getItem(LANGUAGE_STORAGE_KEY) ?? null;
    } catch {
      return null;
    }
  }
}
