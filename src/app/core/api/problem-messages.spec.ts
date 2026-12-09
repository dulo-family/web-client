import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { provideI18nTesting } from '../../../testing/i18n';
import { LocaleService } from '../i18n/locale.service';
import { ProblemMessages } from './problem-messages';

describe('ProblemMessages', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideI18nTesting()] }));

  it('follows the language in a computed that asks it', () => {
    TestBed.inject(LocaleService);
    const messages = TestBed.inject(ProblemMessages);
    const message = TestBed.runInInjectionContext(() =>
      computed(() => messages.message({ type: 'urn:dulo:problem:not-found', status: 404 })),
    );
    const english = message();

    TestBed.inject(TranslocoService).setActiveLang('bg');

    expect(message()).not.toBe(english);
    expect(message()).toBe(TestBed.inject(TranslocoService).translate('problem.not-found'));
  });
});
