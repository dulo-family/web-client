import { convertToParamMap } from '@angular/router';
import {
  fromUsersList,
  hasFilters,
  readUsersQuery,
  usersListParams,
  usersQueryParams,
  usersRequestParams,
} from './users-query';

describe('users query', () => {
  const read = (params: Record<string, string>) => readUsersQuery(convertToParamMap(params));

  it('reads the address, with the server’s defaults for what it leaves out', () => {
    expect(read({})).toEqual({
      status: null,
      q: '',
      level: null,
      provider: null,
      sort: 'first-sign-in',
      order: 'asc',
    });
    expect(
      read({
        status: 'disabled',
        q: '  ivan  ',
        level: 'none',
        provider: 'pocket',
        sort: 'name',
        order: 'desc',
      }),
    ).toEqual({
      status: 'disabled',
      q: 'ivan',
      level: 'none',
      provider: 'pocket',
      sort: 'name',
      order: 'desc',
    });
  });

  it('ignores values it doesn’t know, so a bad address still shows a list', () => {
    expect(
      read({ status: 'gone', level: 'owner', sort: 'age', order: 'up', provider: '' }),
    ).toEqual(read({}));
    expect(read({ q: 'x'.repeat(150) }).q).toHaveLength(100);
  });

  it('asks the server for one page of the tab, with only what differs from its defaults', () => {
    expect(usersRequestParams(read({}), 'pending')).toEqual({ status: 'pending', limit: 50 });
    expect(
      usersRequestParams(
        read({
          q: 'Иван',
          level: 'editor',
          provider: 'pocket',
          sort: 'last-sign-in',
          order: 'desc',
        }),
        'active',
      ),
    ).toEqual({
      status: 'active',
      limit: 50,
      q: 'Иван',
      level: 'editor',
      provider: 'pocket',
      sort: 'last-sign-in',
      order: 'desc',
    });
  });

  it('leaves defaults and empty values out of the address', () => {
    expect(usersQueryParams({ q: '', level: null, provider: 'pocket' })).toEqual({
      q: null,
      level: null,
      provider: 'pocket',
    });
    expect(usersQueryParams({ sort: 'first-sign-in', order: 'asc' })).toEqual({
      sort: null,
      order: null,
    });
    expect(usersQueryParams({ sort: 'name', order: 'desc' })).toEqual({
      sort: 'name',
      order: 'desc',
    });
  });

  it('tells filters from the tab and the order', () => {
    expect(hasFilters(read({ status: 'active', sort: 'name' }))).toBe(false);
    expect(hasFilters(read({ q: 'ivan' }))).toBe(true);
    expect(hasFilters(read({ level: 'none' }))).toBe(true);
    expect(hasFilters(read({ provider: 'pocket' }))).toBe(true);
  });

  it('carries the list’s address to a user’s page and back', () => {
    const state = fromUsersList(convertToParamMap({ status: 'active', q: 'ivan' }));

    expect(usersListParams(state)).toEqual({ status: 'active', q: 'ivan' });
    expect(usersListParams(null)).toBeNull();
    expect(usersListParams({ navigationId: 3 })).toBeNull();
  });
});
