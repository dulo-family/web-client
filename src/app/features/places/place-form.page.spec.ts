import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { settle } from '../../../testing/http';
import { provideI18nTesting } from '../../../testing/i18n';
import { ME } from '../../../testing/me';
import {
  AURA,
  ELLIS_ISLAND,
  FRANCE,
  LOYASSE,
  LYON,
  placeWithRelated,
  placesPage,
} from '../../../testing/places';
import { provideCurrentUser } from '../../../testing/users';
import { API_BASE_URL } from '../../core/api/api';
import { SEARCH_DELAY } from '../../core/api/list-address';
import { Place } from '../../core/records/records';
import { UnsavedChanges } from '../../core/unsaved/unsaved-changes';
import { PlaceFormPage } from './place-form.page';

const API = 'http://api.test/api/v1';

describe('PlaceFormPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<PlaceFormPage>;
  let navigate: ReturnType<typeof vi.spyOn>;

  /** Opens the form: for `place`, for a new place, or for a new place inside `parent`. */
  async function open(place: Place | null, parent?: Place): Promise<HTMLElement> {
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
          useValue: {
            paramMap: of(convertToParamMap(place ? { id: place.id } : {})),
            queryParamMap: of(convertToParamMap(parent ? { in: parent.id } : {})),
          },
        },
        provideCurrentUser(ME),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(PlaceFormPage);
    document.body.append(fixture.nativeElement);
    TestBed.tick();
    const read = place ?? parent;
    if (read) {
      http.expectOne(`${API}/places/${read.id}`).flush(placeWithRelated(read));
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
  /** A field by its label. */
  const field = (root: HTMLElement, label: string) => {
    const host = [...root.querySelectorAll('dulo-input-field, dulo-select-field')].find(
      (f) => text(f.querySelector('label')) === label,
    );
    return host!.querySelector<HTMLInputElement | HTMLSelectElement>('input, select')!;
  };
  const type = async (root: HTMLElement, label: string, value: string) => {
    const input = field(root, label);
    input.value = value;
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
    await page();
  };
  const picker = (root: HTMLElement) =>
    root.querySelector<HTMLInputElement>('input[role="combobox"]')!;
  const pickerHint = (root: HTMLElement) => text(root.querySelector('dulo-record-picker .hint'));
  const pickerError = (root: HTMLElement) => text(root.querySelector('dulo-record-picker .error'));
  const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
  const submit = async (root: HTMLElement) => {
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    await page();
  };
  const unsaved = () => TestBed.inject(UnsavedChanges).any();
  /** Matches the picker's `GET /places`. */
  const search =
    (params: Record<string, string | string[]>) =>
    (request: HttpRequest<unknown>): boolean =>
      request.method === 'GET' &&
      request.url === `${API}/places` &&
      request.params.keys().length === Object.keys(params).length &&
      Object.entries(params).every(([key, value]) =>
        Array.isArray(value)
          ? JSON.stringify(request.params.getAll(key)) === JSON.stringify(value)
          : request.params.get(key) === value,
      );

  it('starts a new place without a type, and asks for a name and a type', async () => {
    const root = await open(null);

    expect(text(root.querySelector('h1'))).toBe('New place');
    const select = field(root, 'Type') as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(text(select.selectedOptions[0])).toBe('Choose a type');
    expect(pickerHint(root)).toBe('The larger place it lies in. Choose a type to narrow the list.');
    expect(unsaved()).toBe(false);

    await submit(root);

    expect([...root.querySelectorAll('.name-type .error')].map(text)).toEqual([
      'Enter a name.',
      'Choose a type.',
    ]);
    expect(field(root, 'Name').getAttribute('aria-invalid')).toBe('true');
    expect(select.getAttribute('aria-invalid')).toBe('true');
    http.expectNone(`${API}/places`);
  });

  it('creates a place lying in one of the larger types, with both coordinates pasted at once', async () => {
    const root = await open(null);
    await type(root, 'Name', ' Villeurbanne ');
    await type(root, 'Type', 'city');
    expect(pickerHint(root)).toBe(
      'Lists only larger places: municipalities, counties, regions, countries, and other places.',
    );

    // Lies in: only the types a city can lie in.
    picker(root).click();
    await page();
    http
      .expectOne(
        search({ limit: '10', type: ['country', 'region', 'county', 'municipality', 'other'] }),
      )
      .flush(placesPage([AURA, ELLIS_ISLAND, FRANCE]));
    await page();
    expect(
      options().map(
        (option) =>
          `${text(option.querySelector('.option-label'))} | ${text(option.querySelector('.option-detail'))}`,
      ),
    ).toEqual([
      'Auvergne-Rhône-Alpes | Region · country France',
      'Ellis Island | Other place',
      'France | Country',
    ]);
    options()[0].click();
    await page();
    expect(picker(root).value).toBe('Auvergne-Rhône-Alpes');
    expect(pickerHint(root)).toBe('Region · country France');

    await type(root, 'Latitude', '45.7719, 4.8902');
    expect(field(root, 'Latitude').value).toBe('45.7719');
    expect(field(root, 'Longitude').value).toBe('4.8902');
    expect(unsaved()).toBe(true);

    await submit(root);
    const request = http.expectOne(`${API}/places`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Villeurbanne',
      type: 'city',
      customType: null,
      enclosedBy: AURA.id,
      coordinates: { latitude: 45.7719, longitude: 4.8902 },
    });
    request.flush(placeWithRelated({ ...request.request.body, id: 'pl-new', version: 0 }));
    await page();

    expect(unsaved()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/places', 'pl-new'], {
      state: undefined,
      replaceUrl: true,
    });
  });

  it('wants both coordinates or neither, each in its range', async () => {
    const root = await open(null);
    await type(root, 'Name', 'Fourvière');
    await type(root, 'Type', 'building');
    await type(root, 'Latitude', '45.7623');
    await submit(root);

    expect(text(root.querySelector('.coordinates .error'))).toBe(
      'Enter the longitude too, or neither.',
    );
    expect(field(root, 'Longitude').getAttribute('aria-invalid')).toBe('true');
    await type(root, 'Longitude', '200');
    expect(text(root.querySelector('.coordinates .error'))).toBe(
      'Enter a longitude from −180 to 180.',
    );
    http.expectNone(`${API}/places`);
  });

  it('edits a place: leaves it out of Lies in, greys the places inside it, and saves against its version', async () => {
    const root = await open(LYON);

    expect(text(root.querySelector('h1'))).toBe('Lyon');
    expect(picker(root).value).toBe('Auvergne-Rhône-Alpes');
    expect(pickerHint(root)).toBe('Region · country France');
    expect(unsaved()).toBe(false);

    picker(root).value = 'l';
    picker(root).dispatchEvent(new Event('input'));
    await page();
    http
      .expectOne(
        search({
          limit: '10',
          q: 'l',
          type: ['country', 'region', 'county', 'municipality', 'other'],
        }),
      )
      .flush(placesPage([LOYASSE, LYON]));
    await page();
    // Lyon itself is left out; Loyasse lies in it, so it can't hold it.
    expect(options()).toHaveLength(1);
    expect(options()[0].getAttribute('aria-disabled')).toBe('true');
    expect(text(options()[0])).toContain('Lies in Lyon, so it can’t hold it');
    picker(root).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await page();

    await type(root, 'Name', 'Lyon (Lugdunum)');
    await submit(root);
    const request = http.expectOne(`${API}/places/${LYON.id}`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get('If-Match')).toBe('"1"');
    expect(request.request.body).toEqual({
      name: 'Lyon (Lugdunum)',
      type: 'city',
      customType: null,
      enclosedBy: AURA.id,
      coordinates: { latitude: 45.764, longitude: 4.8357 },
    });
    request.flush(placeWithRelated({ ...LYON, name: 'Lyon (Lugdunum)', version: 2 }));
    await page();
    expect(navigate).toHaveBeenCalledWith(['/places', LYON.id], {
      state: undefined,
      replaceUrl: true,
    });
  });

  it('says when the type no longer fits the place it lies in, and saves nothing then', async () => {
    const root = await open(LYON);
    await type(root, 'Type', 'country');

    expect(pickerError(root)).toBe(
      'Countries can’t lie in regions. Choose another place or clear it.',
    );
    expect(picker(root).getAttribute('aria-invalid')).toBe('true');
    await submit(root);
    http.expectNone(`${API}/places/${LYON.id}`);

    root.querySelector<HTMLButtonElement>('dulo-record-picker button.clear')!.click();
    await page();
    expect(pickerError(root)).toBeUndefined();
    expect(pickerHint(root)).toBe('Lists only other places: nothing is larger than a country.');
  });

  it('keeps what was typed when the language changes, and says the rest in the new one', async () => {
    const root = await open(LYON);
    await type(root, 'Name', 'Lyon (Lugdunum)');

    TestBed.inject(TranslocoService).setActiveLang('bg');
    await page();

    expect(field(root, 'Име').value).toBe('Lyon (Lugdunum)');
    expect(picker(root).value).toBe('Auvergne-Rhône-Alpes');
    expect(pickerHint(root)).toBe('Регион · държава France');
    expect(unsaved()).toBe(true);
  });

  it('asks what kind of place an other place is, and saves it', async () => {
    const root = await open(null);
    await type(root, 'Name', 'Габрово');
    expect(root.querySelector('.custom-type')).toBeNull();

    await type(root, 'Type', 'other');
    await type(root, 'Kind of place', ' околия ');
    await submit(root);

    const request = http.expectOne(`${API}/places`);
    expect(request.request.body).toEqual({
      name: 'Габрово',
      type: 'other',
      customType: 'околия',
      enclosedBy: null,
      coordinates: null,
    });
    request.flush(placeWithRelated({ ...request.request.body, id: 'pl-new', version: 0 }));
    await page();
  });

  it('starts a new place inside another, and goes back to it', async () => {
    const root = await open(null, LYON);

    expect(picker(root).value).toBe('Lyon');
    expect(text(root.querySelector('a.back'))).toBe('Lyon');
    expect(root.querySelector('a.back')?.getAttribute('href')).toBe('/places/pl-lyon');
    expect(unsaved()).toBe(false);

    await type(root, 'Name', 'Cimetière de Loyasse');
    await type(root, 'Type', 'cemetery');
    await submit(root);
    const request = http.expectOne(`${API}/places`);
    expect(request.request.body).toMatchObject({ enclosedBy: LYON.id });
    request.flush(placeWithRelated({ ...LOYASSE, id: 'pl-new' }));
    await page();
  });

  it('shows why the place could not be loaded', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: LYON.id })),
            queryParamMap: of(convertToParamMap({})),
          },
        },
        provideCurrentUser(ME),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PlaceFormPage);
    TestBed.tick();
    http
      .expectOne(`${API}/places/${LYON.id}`)
      .flush(
        { type: 'urn:dulo:problem:not-found', status: 404 },
        { status: 404, statusText: 'Not Found' },
      );
    const root = await page();

    expect(root.querySelector('form')).toBeNull();
    expect(root.querySelector('dulo-problem-alert')).not.toBeNull();
  });
});
