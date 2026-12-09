import { Location } from '@angular/common';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { provideI18nTesting } from '../../../testing/i18n';
import { ME } from '../../../testing/me';
import { LUCIA, UNNAMED, withRelated } from '../../../testing/people';
import { provideCurrentUser } from '../../../testing/users';
import { API_BASE_URL, Me } from '../../core/api/api';
import { RecordDeletion } from '../../core/records/delete-record';
import { Person } from '../../core/records/records';
import { PersonPage } from './person.page';

const API = 'http://api.test/api/v1';

/** A user with these accesses to people. */
const withPeople = (...access: string[]): Me => ({
  ...ME,
  permissions: [{ feature: 'people', access }],
});

describe('PersonPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<PersonPage>;
  const remove = vi.fn();

  function create(me: Me, person: Person, state?: unknown): void {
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
          useValue: { paramMap: of(convertToParamMap({ id: person.id })) },
        },
        { provide: RecordDeletion, useValue: { delete: remove } },
        provideCurrentUser(me),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    if (state) {
      TestBed.inject(Location).replaceState(`/people/${person.id}`, '', state);
    }
    fixture = TestBed.createComponent(PersonPage);
    TestBed.tick();
  }

  async function open(me: Me, person: Person, state?: unknown): Promise<HTMLElement> {
    create(me, person, state);
    http.expectOne(`${API}/people/${person.id}`).flush(withRelated(person));
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => http.verify());

  const text = (element: Element | null | undefined) =>
    element?.textContent?.replace(/\s+/g, ' ').trim();
  const actions = (page: HTMLElement) =>
    [...page.querySelectorAll('.actions a, .actions button')].map((a) => text(a));

  it('shows a blurred placeholder while the person loads', () => {
    create(withPeople('view'), LUCIA);
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('h1')?.getAttribute('aria-busy')).toBe('true');
    expect(element.querySelector('.content')?.hasAttribute('inert')).toBe(true);

    http.expectOne(`${API}/people/${LUCIA.id}`).flush(withRelated(LUCIA));
  });

  it('shows the person: the shown name as title, sex, and every name in order', async () => {
    const page = await open(withPeople('view'), { ...LUCIA, notes: 'Born in Guadalajara.' });

    expect(text(page.querySelector('h1'))).toBe('Lucía Hernández García');
    expect(text(page.querySelector('.subtitle'))).toBe('Female');
    expect(
      [...page.querySelectorAll('.names .name')].map((li) =>
        [li.querySelector('.text'), li.querySelector('.tag'), li.querySelector('.hint')]
          .map((part) => text(part))
          .filter(Boolean)
          .join(' | '),
      ),
    ).toEqual([
      'Lucía Hernández García | Shown | Birth name · called “Lucha”',
      'Lucía Dubois | Married name',
    ]);
    expect(text(page.querySelector('.notes'))).toBe('Born in Guadalajara.');
  });

  it('names a person without names "Unnamed person", without a sex line', async () => {
    const page = await open(withPeople('view'), UNNAMED);

    expect(text(page.querySelector('h1'))).toBe('Unnamed person');
    expect(page.querySelector('.subtitle')).toBeNull();
    expect(text(page.querySelector('.content .muted'))).toBe('No names yet.');
  });

  it('offers Edit and Delete only with those accesses', async () => {
    expect(actions(await open(withPeople('view'), LUCIA))).toEqual([]);
    TestBed.resetTestingModule();
    expect(actions(await open(withPeople('view', 'create', 'edit'), LUCIA))).toEqual(['Edit']);
    TestBed.resetTestingModule();
    expect(actions(await open(withPeople('view', 'edit', 'delete'), LUCIA))).toEqual([
      'Edit',
      'Delete',
    ]);
  });

  it('links back to the list it came from', async () => {
    const page = await open(withPeople('view'), LUCIA, {
      peopleList: { q: 'dub', sort: 'surname' },
    });

    expect(page.querySelector('a.back')?.getAttribute('href')).toBe('/people?q=dub&sort=surname');
  });

  it('deletes through the delete flow and goes back to the list, saying who', async () => {
    const page = await open(withPeople('view', 'delete'), LUCIA, { peopleList: { q: 'dub' } });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    remove.mockResolvedValue({ unlinked: 3 });

    page.querySelector<HTMLButtonElement>('.actions button')!.click();
    await fixture.whenStable();

    expect(remove).toHaveBeenCalledWith({
      type: 'person',
      id: LUCIA.id,
      url: `${API}/people/${LUCIA.id}`,
      version: LUCIA.version,
      label: 'Lucía Hernández García',
    });
    expect(navigate).toHaveBeenCalledWith(['/people'], {
      queryParams: { q: 'dub' },
      state: { deletedPerson: { name: 'Lucía Hernández García', unlinked: 3 } },
      replaceUrl: true,
    });
  });

  it('stays when the person is kept, and shows a failed deletion with Reload', async () => {
    const page = await open(withPeople('view', 'delete'), LUCIA);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    remove.mockResolvedValueOnce(null);

    page.querySelector<HTMLButtonElement>('.actions button')!.click();
    await fixture.whenStable();
    expect(navigate).not.toHaveBeenCalled();

    remove.mockRejectedValue(
      new HttpErrorResponse({
        status: 412,
        error: { type: 'urn:dulo:problem:concurrent-modification', status: 412 },
      }),
    );
    page.querySelector<HTMLButtonElement>('.actions button')!.click();
    await fixture.whenStable();

    expect(text(page.querySelector('dulo-problem-alert [role="alert"]'))).toContain(
      'Someone else changed this',
    );
    page.querySelector<HTMLButtonElement>('dulo-problem-alert button')!.click();
    TestBed.tick();
    http.expectOne(`${API}/people/${LUCIA.id}`).flush(withRelated(LUCIA));
    await fixture.whenStable();
    expect(page.querySelector('dulo-problem-alert')).toBeNull();
  });
});
