import { convertToParamMap } from '@angular/router';
import {
  deletedEvent,
  eventsListParams,
  eventsQueryParams,
  eventsRequestParams,
  fromEventsList,
  isFiltered,
  isOrdered,
  readEventsQuery,
} from './events-query';

describe('events query', () => {
  it('reads the address, values it doesn’t know as absent', () => {
    expect(readEventsQuery(convertToParamMap({}))).toEqual({
      person: null,
      place: null,
      type: null,
      sort: 'date',
      order: 'asc',
    });
    const query = readEventsQuery(
      convertToParamMap({ person: 'p-1', place: ' ', type: 'birth', sort: 'created', order: 'x' }),
    );
    expect(query).toEqual({
      person: 'p-1',
      place: null,
      type: 'birth',
      sort: 'created',
      order: 'asc',
    });
    expect(isFiltered(query)).toBe(true);
    expect(isOrdered(query)).toBe(true);
    expect(readEventsQuery(convertToParamMap({ type: 'picnic' })).type).toBeNull();
  });

  it('leaves defaults out of the address and the request', () => {
    expect(eventsQueryParams({ person: null, sort: 'date', order: 'asc', type: 'death' })).toEqual({
      person: null,
      sort: null,
      order: null,
      type: 'death',
    });
    expect(
      eventsRequestParams({
        person: 'p-1',
        place: 'pl-1',
        type: null,
        sort: 'date',
        order: 'desc',
      }),
    ).toEqual({ limit: 50, person: 'p-1', place: 'pl-1', order: 'desc' });
  });

  it('carries the list’s query to an event’s page and back', () => {
    const state = fromEventsList(convertToParamMap({ type: 'birth' }));
    expect(eventsListParams(state)).toEqual({ type: 'birth' });
    expect(eventsListParams(null)).toBeNull();
    expect(deletedEvent({ deletedEvent: { label: 'Birth, 1890' } })).toBe('Birth, 1890');
    expect(deletedEvent({})).toBeNull();
  });
});
