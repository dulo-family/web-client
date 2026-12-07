import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { provideI18nTesting } from '../../../testing/i18n';
import { RecordOptions } from './record-options';

describe('RecordOptions', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideI18nTesting()] }));

  it('offers only female and male as a sex', () => {
    const options = TestBed.inject(RecordOptions);

    expect(options.sexes()).toEqual([
      { value: 'female', label: 'Female' },
      { value: 'male', label: 'Male' },
    ]);
  });

  it('translates every choice again when the language changes', () => {
    const options = TestBed.inject(RecordOptions);
    expect(options.dateModifiers()[1]).toEqual({ value: 'about', label: 'About' });

    TestBed.inject(TranslocoService).setActiveLang('bg');

    expect(options.dateModifiers()[1]).toEqual({ value: 'about', label: 'Около' });
    expect(options.nameTypes().map((option) => option.label)).toEqual([
      'Рождено име',
      'Име след брака',
      'Известен/известна още като',
      'Религиозно име',
      'Друго име',
    ]);
  });

  it('has a label for every value of every field', () => {
    const options = TestBed.inject(RecordOptions);
    const lists = [
      options.sexes(),
      options.nameTypes(),
      options.relationshipTypes(),
      options.childRelations(),
      options.eventTypes(),
      options.participantRoles(),
      options.placeTypes(),
      options.dateModifiers(),
    ];

    for (const option of lists.flat()) {
      expect(option.label).not.toContain('records.');
    }
  });
});
