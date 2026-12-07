import { nameLabel, nameLabelSurnameFirst, personLabel } from './records';

describe('record labels', () => {
  it('reads a name with its prefix and suffix, skipping the parts it doesn’t have', () => {
    expect(nameLabel({ type: 'birth', prefix: 'Dr.', given: 'Jürgen', surname: 'Müller' })).toBe(
      'Dr. Jürgen Müller',
    );
    expect(nameLabel({ type: 'birth', given: 'John', surname: 'Smith', suffix: 'Jr.' })).toBe(
      'John Smith Jr.',
    );
    expect(nameLabel({ type: 'birth', given: 'María José', surname: 'García López' })).toBe(
      'María José García López',
    );
    expect(nameLabel({ type: 'birth', surname: 'Петров', given: '  ' })).toBe('Петров');
  });

  it('leaves the nickname out of the label', () => {
    expect(
      nameLabel({ type: 'birth', given: 'Lucía', surname: 'Hernández', nickname: 'Lucha' }),
    ).toBe('Lucía Hernández');
  });

  it('puts the surname first for lists sorted by surname', () => {
    expect(nameLabelSurnameFirst({ type: 'birth', given: 'Pieter', surname: 'van der Berg' })).toBe(
      'van der Berg, Pieter',
    );
    expect(
      nameLabelSurnameFirst({ type: 'birth', given: 'John', surname: 'Smith', suffix: 'Jr.' }),
    ).toBe('Smith, John Jr.');
    expect(nameLabelSurnameFirst({ type: 'birth', surname: 'Wójcik' })).toBe('Wójcik');
    expect(nameLabelSurnameFirst({ type: 'birth', given: 'Łukasz' })).toBe('Łukasz');
  });

  it('names a person by their first name, in either order', () => {
    const person = {
      names: [
        { type: 'married' as const, given: 'Lucía', surname: 'Dubois' },
        { type: 'birth' as const, given: 'Lucía', surname: 'Hernández García' },
      ],
    };

    expect(personLabel(person)).toBe('Lucía Dubois');
    expect(personLabel(person, 'surname')).toBe('Dubois, Lucía');
  });

  it('has no label for a person without names', () => {
    expect(personLabel({ names: [] })).toBeNull();
  });
});
