import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { DUBOIS_FAMILY, MARRIAGE, eventWithRelated, personSummary } from '../../../testing/events';
import { settle } from '../../../testing/http';
import { provideI18nTesting } from '../../../testing/i18n';
import { ME } from '../../../testing/me';
import { FRANCOIS, IVAN, JOHN, LUCIA, noRelated, peoplePage } from '../../../testing/people';
import { provideCurrentUser } from '../../../testing/users';
import { API_BASE_URL } from '../../core/api/api';
import { SEARCH_DELAY } from '../../core/api/list-address';
import type { Event as EventRecord, FamilyPage } from '../../core/records/records';
import { UnsavedChanges } from '../../core/unsaved/unsaved-changes';
import { EventFormPage } from './event-form.page';

const API = 'http://api.test/api/v1';

/** `GET /families` with the Dubois family, its partners named. */
const FAMILIES: FamilyPage = {
  items: [
    {
      id: DUBOIS_FAMILY.id,
      partners: DUBOIS_FAMILY.partners,
      relationshipType: 'married',
      children: [],
      version: 1,
    },
  ],
  next: null,
  total: 1,
  related: {
    ...noRelated(),
    people: { [LUCIA.id]: personSummary(LUCIA), [FRANCOIS.id]: personSummary(FRANCOIS) },
  },
};

describe('EventFormPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<EventFormPage>;
  let navigate: ReturnType<typeof vi.spyOn>;

  /** Opens the form: for `event`, or for a new event. */
  async function open(event: EventRecord | null): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        { provide: SEARCH_DELAY, useValue: 0 },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap(event ? { id: event.id } : {})) },
        },
        provideCurrentUser(ME),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(EventFormPage);
    document.body.append(fixture.nativeElement);
    TestBed.tick();
    if (event) {
      http.expectOne(`${API}/events/${event.id}`).flush(eventWithRelated(event));
    }
    return page();
  }

  async function page(): Promise<HTMLElement> {
    await settle();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => {
    http.verify();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();
  /** A field by its label: an input, a select, or a picker's or a date part's field. */
  const field = (root: ParentNode, label: string) => {
    const host = [
      ...root.querySelectorAll(
        'dulo-input-field, dulo-select-field, dulo-record-picker, dulo-date-part, dulo-text-field',
      ),
    ].find((f) => text(f.querySelector('label')) === label);
    return host!.querySelector<HTMLInputElement | HTMLSelectElement>('input, select, textarea')!;
  };
  const type = async (root: ParentNode, label: string, value: string) => {
    const input = field(root, label);
    input.value = value;
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
    await page();
  };
  const cards = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('.person-card')];
  const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
  const button = (root: HTMLElement, label: string) =>
    [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => text(b) === label)!;
  const submit = async (root: HTMLElement) => {
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    await page();
  };
  const unsaved = () => TestBed.inject(UnsavedChanges).any();
  const get =
    (path: string, params: Record<string, string>) =>
    (request: HttpRequest<unknown>): boolean =>
      request.method === 'GET' &&
      request.url === `${API}${path}` &&
      request.params.keys().length === Object.keys(params).length &&
      Object.entries(params).every(([key, value]) => request.params.get(key) === value);

  /** Opens a picker and picks the option with this label. */
  async function pick(
    root: ParentNode,
    label: string,
    answer: () => void,
    option: string,
  ): Promise<void> {
    field(root, label).click();
    await page();
    answer();
    await page();
    const found = options().find((o) => text(o.querySelector('.option-label')) === option);
    found!.click();
    await page();
  }

  it('starts a new event without a type, and asks for one', async () => {
    const root = await open(null);

    expect(text(root.querySelector('h1'))).toBe('New event');
    const select = field(root, 'Type') as HTMLSelectElement;
    expect(text(select.selectedOptions[0])).toBe('Choose a type');
    expect(text(root.querySelector('[aria-labelledby="event-form-people"] > p.muted'))).toBe(
      'Nobody is named yet.',
    );
    expect(unsaved()).toBe(false);

    await submit(root);

    expect(text(root.querySelector('.type-error'))).toBe('Choose a type.');
    expect(select.getAttribute('aria-invalid')).toBe('true');
    http.expectNone(`${API}/events`);
  });

  it('creates an event with a date, a person and a role', async () => {
    const root = await open(null);
    await type(root, 'Type', 'birth');
    await type(root, 'Year', '1890');
    expect(text(root.querySelector('.shown'))).toBe('Shown as 1890');
    expect(unsaved()).toBe(true);

    button(root, 'Add a person').click();
    await page();
    await submit(root);
    expect(text(cards(root)[0].querySelector('.error'))).toBe(
      'Choose a person, or remove this card.',
    );
    http.expectNone(`${API}/events`);

    await pick(
      cards(root)[0],
      'Person',
      () => http.expectOne(get('/people', { limit: '10' })).flush(peoplePage([IVAN, JOHN])),
      'Иван Петров',
    );
    await submit(root);

    const request = http.expectOne(`${API}/events`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      type: 'birth',
      customType: null,
      date: {
        modifier: 'exact',
        start: { year: 1890, month: null, day: null },
        end: null,
        text: null,
      },
      place: null,
      family: null,
      participants: [{ person: IVAN.id, role: 'principal' }],
      description: null,
    });
    request.flush(eventWithRelated({ ...MARRIAGE, id: 'e-new' }));
    await page();
    expect(navigate).toHaveBeenCalledWith(['/events', 'e-new'], {
      state: undefined,
      replaceUrl: true,
    });
  });

  it('offers a family only on the types a family can take part in', async () => {
    const root = await open(null);
    const pickers = () => [...root.querySelectorAll('dulo-record-picker label')].map(text);
    expect(pickers()).toEqual(['Place']);
    await type(root, 'Type', 'birth');
    expect(pickers()).toEqual(['Place']);
    await type(root, 'Type', 'marriage');
    expect(pickers()).toEqual(['Place', 'Family']);
  });

  it('says when an event about one person has a family, and saves nothing then', async () => {
    const root = await open(MARRIAGE);
    await type(root, 'Type', 'death');
    await submit(root);

    expect(text(root.querySelector('dulo-record-picker .error'))).toBe(
      'This type of event can’t belong to a family. Clear the family or choose another type.',
    );
    http.expectNone(`${API}/events/${MARRIAGE.id}`);
  });

  it('asks what happened for “Something else”', async () => {
    const root = await open(null);
    await type(root, 'Type', 'custom');
    await submit(root);

    expect(text(root.querySelector('.custom-type-error'))).toBe('Say what happened.');
    await type(root, 'What happened', 'Census');
    await submit(root);
    const request = http.expectOne(`${API}/events`);
    expect(request.request.body).toMatchObject({ type: 'custom', customType: 'Census' });
    request.flush(eventWithRelated({ ...MARRIAGE, id: 'e-new' }));
  });

  it('edits an event: greys the family’s partners and saves against its version', async () => {
    const root = await open(MARRIAGE);

    expect(text(root.querySelector('h1'))).toBe('Marriage');
    expect((field(root, 'Family') as HTMLInputElement).value).toBe(
      'Lucía Hernández García & François Dubois',
    );
    expect(cards(root)).toHaveLength(1);
    expect((field(cards(root)[0], 'Person') as HTMLInputElement).value).toBe('John Smith Jr.');
    expect((field(cards(root)[0], 'Role') as HTMLSelectElement).value).toBe('witness');
    expect(unsaved()).toBe(false);

    button(root, 'Add a person').click();
    await page();
    field(cards(root)[1], 'Person').click();
    await page();
    http.expectOne(get('/people', { limit: '10' })).flush(peoplePage([FRANCOIS, JOHN, IVAN]));
    await page();
    expect(options().map((o) => [o.getAttribute('aria-disabled'), text(o)])).toEqual([
      ['true', expect.stringContaining('Takes part through the family')],
      ['true', expect.stringContaining('Takes part already')],
      [null, expect.stringContaining('Иван Петров')],
    ]);
    options()[2].click();
    await page();
    await type(cards(root)[1], 'Role', 'officiant');

    await submit(root);
    const request = http.expectOne(`${API}/events/${MARRIAGE.id}`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get('If-Match')).toBe('"3"');
    expect(request.request.body).toMatchObject({
      family: DUBOIS_FAMILY.id,
      participants: [
        { person: JOHN.id, role: 'witness' },
        { person: IVAN.id, role: 'officiant' },
      ],
    });
    request.flush(eventWithRelated({ ...MARRIAGE, version: 4 }));
    await page();
    expect(navigate).toHaveBeenCalledWith(['/events', MARRIAGE.id], {
      state: undefined,
      replaceUrl: true,
    });
  });

  it('drops a family’s partners from the people when it is picked', async () => {
    const root = await open(null);
    await type(root, 'Type', 'marriage');
    button(root, 'Add a person').click();
    await page();
    await pick(
      cards(root)[0],
      'Person',
      () => http.expectOne(get('/people', { limit: '10' })).flush(peoplePage([LUCIA])),
      'Lucía Hernández García',
    );
    expect(cards(root)).toHaveLength(1);

    await pick(
      root,
      'Family',
      () => http.expectOne(get('/families', { limit: '10' })).flush(FAMILIES),
      'Lucía Hernández García & François Dubois',
    );
    expect(cards(root)).toHaveLength(0);
    expect(text(root.querySelector('[aria-labelledby="event-form-people"] > p.hint'))).toBe(
      'The family’s partners take part through it; add the others here.',
    );
  });

  it('moves people up and down', async () => {
    const root = await open({
      ...MARRIAGE,
      participants: [
        { person: JOHN.id, role: 'witness' },
        { person: IVAN.id, role: 'officiant' },
      ],
    });
    const names = () =>
      cards(root).map((card) => (field(card, 'Person') as HTMLInputElement).value);
    expect(names()).toEqual(['John Smith Jr.', 'Иван Петров']);

    cards(root)[1].querySelector<HTMLButtonElement>('[data-move="-1"]')!.click();
    await page();
    expect(names()).toEqual(['Иван Петров', 'John Smith Jr.']);
    expect(text(root.querySelector('[role="status"].visually-hidden'))).toBe(
      'Moved to place 1 of 2.',
    );
    expect(unsaved()).toBe(true);
  });
});
