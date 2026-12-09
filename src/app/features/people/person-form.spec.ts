import { LUCIA } from '../../../testing/people';
import { blankDraft, blankName, draftOf, nameValid, personRequest, sameDraft } from './person-form';

describe('person form', () => {
  it('saves trimmed parts and leaves the empty ones out', () => {
    const draft = {
      names: [{ ...blankName(), given: ' Pieter ', surname: 'van der Berg', suffix: '  ' }],
      sex: 'male' as const,
      notes: '   ',
    };

    expect(personRequest(draft)).toEqual({
      names: [{ type: 'birth', given: 'Pieter', surname: 'van der Berg' }],
      sex: 'male',
      notes: null,
    });
  });

  it('needs a given name or a surname in each name', () => {
    expect(nameValid({ ...blankName(), surname: 'Petrov' })).toBe(true);
    expect(nameValid({ ...blankName(), nickname: 'Lucha', given: ' ' })).toBe(false);
  });

  it('compares forms by what they would save', () => {
    const lucia = draftOf(LUCIA);

    expect(sameDraft(lucia, draftOf(LUCIA))).toBe(true);
    expect(sameDraft(lucia, { ...lucia, notes: '  ' })).toBe(true);
    expect(sameDraft(lucia, { ...lucia, names: [...lucia.names].reverse() })).toBe(false);
    expect(sameDraft(blankDraft(), blankDraft())).toBe(true);
  });
});
