import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { settle } from '../../../testing/http';
import { provideI18nTesting } from '../../../testing/i18n';
import { ME } from '../../../testing/me';
import { IVAN, LUCIA, withRelated } from '../../../testing/people';
import { provideCurrentUser } from '../../../testing/users';
import { API_BASE_URL } from '../../core/api/api';
import { Person } from '../../core/records/records';
import { UnsavedChanges } from '../../core/unsaved/unsaved-changes';
import { PersonFormPage } from './person-form.page';

const API = 'http://api.test/api/v1';

describe('PersonFormPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<PersonFormPage>;
  let navigate: ReturnType<typeof vi.spyOn>;

  async function open(person: Person | null): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap(person ? { id: person.id } : {})) },
        },
        provideCurrentUser(ME),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(PersonFormPage);
    TestBed.tick();
    if (person) {
      http.expectOne(`${API}/people/${person.id}`).flush(withRelated(person));
    }
    return page();
  }

  async function page(): Promise<HTMLElement> {
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => http.verify());

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();
  const cards = (page: HTMLElement) => [...page.querySelectorAll<HTMLElement>('.name-card')];
  /** A field of a name's card, by its label. */
  const field = (card: HTMLElement, label: string) => {
    const host = [...card.querySelectorAll('dulo-input-field, dulo-select-field')].find(
      (f) => text(f.querySelector('label')) === label,
    );
    return host!.querySelector<HTMLInputElement | HTMLSelectElement>('input, select')!;
  };
  const type = async (card: HTMLElement, label: string, value: string) => {
    const input = field(card, label);
    input.value = value;
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
    await fixture.whenStable();
  };
  const button = (root: HTMLElement, label: string) =>
    [...root.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => text(b) === label || b.getAttribute('aria-label') === label,
    )!;
  const submit = async (page: HTMLElement) => {
    page.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
    await fixture.whenStable();
  };
  const unsaved = () => TestBed.inject(UnsavedChanges).any();

  it('starts a new person with one empty name, and asks for a given name or a surname', async () => {
    const page = await open(null);

    expect(text(page.querySelector('h1'))).toBe('New person');
    expect(cards(page).map((card) => text(card.querySelector('legend')))).toEqual(['Name 1 Shown']);
    expect(unsaved()).toBe(false);
    // A father's name, as Bulgarian names have, goes with the given names.
    const given = field(cards(page)[0], 'Given names');
    expect(text(document.getElementById(given.getAttribute('aria-describedby')!))).toBe(
      'With the father’s name, if one is used',
    );

    await submit(page);

    expect(text(cards(page)[0].querySelector('.error'))).toBe('Enter a given name or a surname.');
    expect(given.getAttribute('aria-invalid')).toBe('true');
    expect(
      given
        .getAttribute('aria-describedby')!
        .split(' ')
        .map((id) => text(document.getElementById(id))),
    ).toEqual(['With the father’s name, if one is used', 'Enter a given name or a surname.']);
    http.expectNone(`${API}/people`);
  });

  it('creates the person and goes to their page', async () => {
    const page = await open(null);
    await type(cards(page)[0], 'Given names', ' Łukasz ');
    await type(cards(page)[0], 'Surnames', 'Wójcik');
    page.querySelector<HTMLInputElement>('input[type="radio"][value="male"]')!.click();
    await fixture.whenStable();
    expect(unsaved()).toBe(true);

    await submit(page);
    const request = http.expectOne(`${API}/people`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      names: [{ type: 'birth', given: 'Łukasz', surname: 'Wójcik' }],
      sex: 'male',
      notes: null,
    });
    request.flush(
      withRelated({ id: 'p-new', names: request.request.body.names, sex: 'male', version: 0 }),
    );
    await settle();

    expect(unsaved()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/people', 'p-new'], {
      state: undefined,
      replaceUrl: true,
    });
  });

  it('edits the names: reorders, removes and adds them, and saves against the version read', async () => {
    const page = await open(LUCIA);
    expect(text(page.querySelector('h1'))).toBe('Lucía Hernández García');
    expect(field(cards(page)[0], 'Nickname').value).toBe('Lucha');
    expect(button(cards(page)[0], 'Move name 1 up').disabled).toBe(true);
    expect(button(cards(page)[1], 'Move name 2 down').disabled).toBe(true);

    button(cards(page)[1], 'Move name 2 up').click();
    await fixture.whenStable();
    expect(field(cards(page)[0], 'Surnames').value).toBe('Dubois');
    expect(text(cards(page)[0].querySelector('.tag'))).toBe('Shown');
    // The moved card lights up, keeps the focus (on down: up can't go further) and says where it went.
    expect(cards(page)[0].classList).toContain('moved');
    expect(cards(page)[1].classList).not.toContain('moved');
    expect(document.activeElement).toBe(button(cards(page)[0], 'Move name 1 down'));
    expect(text(page.querySelector('.section [role="status"]'))).toBe('Moved to place 1 of 2.');

    button(page, 'Add name').click();
    await fixture.whenStable();
    expect(cards(page)).toHaveLength(3);
    expect(document.activeElement).toBe(field(cards(page)[2], 'Given names'));
    await type(cards(page)[2], 'Kind of name', 'religious');
    await type(cards(page)[2], 'Given names', 'María Lucía');

    button(cards(page)[1], 'Remove name 2').click();
    await fixture.whenStable();

    await submit(page);
    const request = http.expectOne(`${API}/people/${LUCIA.id}`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get('If-Match')).toBe('"1"');
    expect(request.request.body.names).toEqual([
      { type: 'married', given: 'Lucía', surname: 'Dubois' },
      { type: 'religious', given: 'María Lucía' },
    ]);
    request.flush(withRelated({ ...LUCIA, names: request.request.body.names, version: 2 }));
    await settle();

    expect(navigate).toHaveBeenCalledWith(['/people', LUCIA.id], {
      state: undefined,
      replaceUrl: true,
    });
  });

  it('clears the sex back to unknown', async () => {
    const page = await open(IVAN);
    expect(page.querySelector<HTMLInputElement>('input[value="male"]')!.checked).toBe(true);

    button(page, 'Clear').click();
    await fixture.whenStable();

    expect(page.querySelector('input[type="radio"]:checked')).toBeNull();
    expect(button(page, 'Clear')).toBeUndefined();
    expect(unsaved()).toBe(true);
  });

  it('keeps a sex of other, which is not offered, as a choice while the person has it', async () => {
    const page = await open({ ...IVAN, sex: 'other' });

    expect([...page.querySelectorAll('.choice')].map((choice) => text(choice))).toEqual([
      'Female',
      'Male',
      'Other',
    ]);
  });

  it('offers Reload after someone else changed the person, and starts over from them', async () => {
    const page = await open(LUCIA);
    await type(cards(page)[0], 'Nickname', 'Luci');

    await submit(page);
    http
      .expectOne(`${API}/people/${LUCIA.id}`)
      .flush(
        { type: 'urn:dulo:problem:concurrent-modification', status: 412 },
        { status: 412, statusText: 'Precondition Failed' },
      );
    await settle();
    await fixture.whenStable();
    expect(navigate).not.toHaveBeenCalled();

    button(page.querySelector('dulo-problem-alert')!, 'Reload').click();
    TestBed.tick();
    http
      .expectOne(`${API}/people/${LUCIA.id}`)
      .flush(withRelated({ ...LUCIA, notes: 'Changed elsewhere.', version: 2 }));
    await fixture.whenStable();

    expect(field(cards(page)[0], 'Nickname').value).toBe('Lucha');
    expect(page.querySelector('textarea')!.value).toBe('Changed elsewhere.');
    expect(page.querySelector('dulo-problem-alert')).toBeNull();
    expect(unsaved()).toBe(false);
  });

  it('shows why the person could not be loaded', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'gone' })) } },
        provideCurrentUser(ME),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PersonFormPage);
    TestBed.tick();
    http
      .expectOne(`${API}/people/gone`)
      .flush(
        { type: 'urn:dulo:problem:not-found', status: 404 },
        { status: 404, statusText: 'Not Found' },
      );
    const element = await page();

    expect(text(element.querySelector('dulo-problem-alert'))).toBe(
      'This doesn’t exist, or no longer exists.',
    );
    expect(element.querySelector('form')).toBeNull();
  });
});
