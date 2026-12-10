import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CENSUS, MARRIAGE, eventWithRelated } from '../../../testing/events';
import { provideI18nTesting } from '../../../testing/i18n';
import { ME } from '../../../testing/me';
import { provideCurrentUser } from '../../../testing/users';
import { API_BASE_URL, Me } from '../../core/api/api';
import { RecordDeletion } from '../../core/records/delete-record';
import { Event } from '../../core/records/records';
import { EventPage } from './event.page';

const API = 'http://api.test/api/v1';

/** A user with these accesses to events, who may view people and places too. */
const withEvents = (...access: string[]): Me => ({
  ...ME,
  permissions: [
    { feature: 'events', access },
    { feature: 'people', access: ['view'] },
    { feature: 'places', access: ['view'] },
  ],
});

describe('EventPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<EventPage>;
  const remove = vi.fn();

  async function open(me: Me, event: Event, state?: unknown): Promise<HTMLElement> {
    remove.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ id: event.id })) },
        },
        { provide: RecordDeletion, useValue: { delete: remove } },
        provideCurrentUser(me),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    if (state) {
      TestBed.inject(Location).replaceState(`/events/${event.id}`, '', state);
    }
    fixture = TestBed.createComponent(EventPage);
    TestBed.tick();
    http.expectOne(`${API}/events/${event.id}`).flush(eventWithRelated(event));
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => http.verify());

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();
  /** Each detail as "Term: value", the lines of a value joined with " / ". */
  const details = (page: HTMLElement) =>
    [...page.querySelectorAll('.detail')].map((detail) => {
      const value = detail.querySelector('dd')!;
      const lines = value.classList.contains('stack') ? [...value.children] : [value];
      return `${text(detail.querySelector('dt'))}: ${lines.map(text).join(' / ')}`;
    });
  const people = (page: HTMLElement) =>
    [...page.querySelectorAll('.rows .row')].map(
      (row) => `${text(row.querySelector('.name'))}: ${text(row.querySelector('.hint'))}`,
    );
  const actions = (page: HTMLElement) =>
    [...page.querySelectorAll('.actions a, .actions button')].map((a) => text(a));

  it('shows the type and date, the place with where it lies, the family and the people', async () => {
    const page = await open(withEvents('view'), MARRIAGE);

    expect(text(page.querySelector('h1'))).toBe('Marriage');
    expect(text(page.querySelector('.subtitle'))).toBe('June 12, 1912');
    expect(details(page)).toEqual([
      'Date: June 12, 1912 / As the source writes it: “12 juin 1912”',
      'Place: Lyon, Auvergne-Rhône-Alpes, France',
      'Family: Lucía Hernández García & François Dubois',
    ]);
    expect(page.querySelector('.detail a')?.getAttribute('href')).toBe('/places/pl-lyon');
    // The partners take part through the family.
    expect(people(page)).toEqual([
      'Lucía Hernández García: Partner, through the family',
      'François Dubois: Partner, through the family',
      'John Smith Jr.: Witness',
    ]);
    expect(page.querySelector('.rows a')?.getAttribute('href')).toBe('/people/p-lucia');
    expect(text(page.querySelector('.prose'))).toBe('Civil and church wedding on the same day.');
  });

  it('says what isn’t known about an event', async () => {
    const page = await open(withEvents('view'), CENSUS);

    expect(text(page.querySelector('h1'))).toBe('Census');
    expect(text(page.querySelector('.subtitle'))).toBe('Date not known');
    expect(details(page)).toEqual(['Date: Not known', 'Place: Not known']);
    expect(text(page.querySelector('#event-people + p'))).toBe('Nobody is named in this event.');
    expect(page.querySelector('.prose')).toBeNull();
    expect(text(page.querySelector('.hint'))).toBe(
      'You can view this event. Contributors and above can change it.',
    );
  });

  it('offers Edit and Delete only with those accesses, and links back to the list', async () => {
    expect(actions(await open(withEvents('view'), CENSUS))).toEqual([]);
    TestBed.resetTestingModule();
    const page = await open(withEvents('view', 'edit', 'delete'), CENSUS, {
      eventsList: { type: 'custom' },
    });
    expect(actions(page)).toEqual(['Edit', 'Delete']);
    expect(page.querySelector('.actions a')?.getAttribute('href')).toBe('/events/e-census/edit');
    expect(page.querySelector('a.back')?.getAttribute('href')).toBe('/events?type=custom');
  });

  it('deletes through the delete flow and goes back to the list, saying which event', async () => {
    const page = await open(withEvents('view', 'delete'), MARRIAGE, {
      eventsList: { person: 'p-lucia' },
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    remove.mockResolvedValue({ unlinked: 0 });

    page.querySelector<HTMLButtonElement>('.actions button')!.click();
    await fixture.whenStable();

    expect(remove).toHaveBeenCalledWith({
      type: 'event',
      id: MARRIAGE.id,
      url: `${API}/events/${MARRIAGE.id}`,
      version: MARRIAGE.version,
      label: 'Marriage, June 12, 1912',
    });
    expect(navigate).toHaveBeenCalledWith(['/events'], {
      queryParams: { person: 'p-lucia' },
      state: { deletedEvent: { label: 'Marriage, June 12, 1912' } },
      replaceUrl: true,
    });
  });
});
