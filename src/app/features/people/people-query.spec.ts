import { convertToParamMap } from '@angular/router';
import { isOrdered, peopleQueryParams, peopleRequestParams, readPeopleQuery } from './people-query';

describe('people query', () => {
  it('reads the address, with defaults for what it lacks or doesn’t know', () => {
    expect(readPeopleQuery(convertToParamMap({}))).toEqual({ q: '', sort: 'given', order: 'asc' });
    expect(
      readPeopleQuery(convertToParamMap({ q: '  lucía ', sort: 'surname', order: 'desc' })),
    ).toEqual({ q: 'lucía', sort: 'surname', order: 'desc' });
    expect(readPeopleQuery(convertToParamMap({ sort: 'age', order: 'up' }))).toEqual({
      q: '',
      sort: 'given',
      order: 'asc',
    });
  });

  it('cuts a search to the length the server takes', () => {
    expect(readPeopleQuery(convertToParamMap({ q: 'a'.repeat(150) })).q).toHaveLength(100);
  });

  it('leaves defaults and an empty search out of the address', () => {
    expect(peopleQueryParams({ q: '', sort: 'given', order: 'asc' })).toEqual({
      q: null,
      sort: null,
      order: null,
    });
    expect(peopleQueryParams({ q: 'Петров', sort: 'surname', order: 'desc' })).toEqual({
      q: 'Петров',
      sort: 'surname',
      order: 'desc',
    });
    expect(peopleQueryParams({ order: 'desc' })).toEqual({ order: 'desc' });
  });

  it('asks the server with only what differs from its defaults', () => {
    expect(peopleRequestParams({ q: '', sort: 'given', order: 'asc' })).toEqual({ limit: 50 });
    expect(peopleRequestParams({ q: 'müller', sort: 'surname', order: 'asc' })).toEqual({
      limit: 50,
      q: 'müller',
      sort: 'surname',
    });
    expect(peopleRequestParams({ q: '', sort: 'given', order: 'desc' })).toEqual({
      limit: 50,
      order: 'desc',
    });
  });

  it('knows when the order isn’t the default', () => {
    expect(isOrdered({ q: 'x', sort: 'given', order: 'asc' })).toBe(false);
    expect(isOrdered({ q: '', sort: 'surname', order: 'asc' })).toBe(true);
    expect(isOrdered({ q: '', sort: 'given', order: 'desc' })).toBe(true);
  });
});
