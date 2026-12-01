import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideI18nTesting } from '../../../../testing/i18n';
import { ME } from '../../../../testing/me';
import { API_BASE_URL, Me, Tree } from '../../../core/api/api';
import { Access, CurrentUser, canAccess } from '../../../core/auth/current-user';
import { TreeSettingsPage } from './tree-settings.page';

const TREE_URL = 'http://api.test/api/v1/tree';

const TREE: Tree = {
  id: 't1',
  name: 'The Smiths',
  description: 'Since 1820',
  version: 3,
  features: [
    { key: 'people', enabled: true, locked: false },
    { key: 'map-view', enabled: false, locked: false },
    { key: 'audit-log', enabled: true, locked: true },
    { key: 'administration', enabled: true, locked: true },
  ],
};

const EDITOR: Me = {
  ...ME,
  permissions: [{ feature: 'administration', access: ['view', 'edit'] }],
};

describe('TreeSettingsPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<TreeSettingsPage>;

  function create(me: Me): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        {
          provide: CurrentUser,
          useValue: { can: (feature: string, access: Access) => canAccess(me, feature, access) },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TreeSettingsPage);
    TestBed.tick();
  }

  afterEach(() => http.verify());

  async function page(): Promise<HTMLElement> {
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const form = (page: HTMLElement) => page.querySelector('form')!;
  const nameInput = (page: HTMLElement) => page.querySelector<HTMLInputElement>('input')!;
  const switches = (page: HTMLElement) => [
    ...page.querySelectorAll<HTMLButtonElement>('[role="switch"]'),
  ];
  const labels = (page: HTMLElement) =>
    [...page.querySelectorAll('dulo-toggle .label')].map((label) => label.textContent);
  const saveButton = (page: HTMLElement) =>
    page.querySelector<HTMLButtonElement>('button[type="submit"]')!;

  function type(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  it('shows a blurred placeholder while the tree loads, then the tree', async () => {
    create(EDITOR);
    // Not whenStable(): it would wait for the request.
    TestBed.tick();
    let element = fixture.nativeElement as HTMLElement;

    expect(form(element).getAttribute('aria-busy')).toBe('true');
    expect(form(element).hasAttribute('inert')).toBe(true);
    expect(nameInput(element).value).toBe('The family tree');

    http.expectOne(TREE_URL).flush(TREE);
    element = await page();

    expect(form(element).getAttribute('aria-busy')).toBeNull();
    expect(nameInput(element).value).toBe('The Smiths');
    expect(element.querySelector('textarea')!.value).toBe('Since 1820');
    // Administration can't be switched off, so it isn't listed.
    expect(labels(element)).toEqual(['People', 'Map', 'Change history']);
    expect(switches(element).map((s) => s.getAttribute('aria-checked'))).toEqual([
      'true',
      'false',
      'true',
    ]);
    expect(switches(element).map((s) => s.disabled)).toEqual([false, false, true]);
    expect(element.textContent).toContain('Set by the server configuration.');
    expect(saveButton(element).disabled).toBe(true);
  });

  it('saves the changes against the version it read', async () => {
    create(EDITOR);
    http.expectOne(TREE_URL).flush(TREE);
    let element = await page();

    type(nameInput(element), '  The Smith family ');
    switches(element)[1].click();
    element = await page();
    expect(saveButton(element).disabled).toBe(false);

    saveButton(element).click();
    const request = http.expectOne({ method: 'PATCH', url: TREE_URL });
    expect(request.request.headers.get('If-Match')).toBe('"3"');
    expect(request.request.body).toEqual({
      name: 'The Smith family',
      description: 'Since 1820',
      enabledFeatures: ['people', 'map-view', 'audit-log', 'administration'],
    });
    request.flush({
      ...TREE,
      name: 'The Smith family',
      version: 4,
      features: TREE.features.map((f) => (f.key === 'map-view' ? { ...f, enabled: true } : f)),
    });
    element = await page();

    expect(element.querySelector('[role="status"]')?.textContent).toContain('Changes saved.');
    expect(saveButton(element).disabled).toBe(true);
    expect(nameInput(element).value).toBe('The Smith family');

    type(nameInput(element), 'The Smiths');
    element = await page();
    expect(element.querySelector('[role="status"]')?.textContent?.trim()).toBe('');
  });

  it('asks for a name', async () => {
    create(EDITOR);
    http.expectOne(TREE_URL).flush(TREE);
    let element = await page();

    type(nameInput(element), '   ');
    element = await page();
    saveButton(element).click();
    element = await page();

    expect(element.textContent).toContain('Enter a name of up to 200 characters.');
    expect(nameInput(element).getAttribute('aria-invalid')).toBe('true');
    http.expectNone({ method: 'PATCH' });
  });

  it('says when someone else changed the tree, and reloads it', async () => {
    create(EDITOR);
    http.expectOne(TREE_URL).flush(TREE);
    let element = await page();

    type(nameInput(element), 'Mine');
    element = await page();
    saveButton(element).click();
    http
      .expectOne({ method: 'PATCH', url: TREE_URL })
      .flush(
        { type: 'urn:dulo:problem:concurrent-modification', status: 412 },
        { status: 412, statusText: 'Precondition Failed' },
      );
    element = await page();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Someone else changed this in the meantime.',
    );
    const reload = [...element.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Reload',
    )!;
    reload.click();
    TestBed.tick();
    http.expectOne(TREE_URL).flush({ ...TREE, name: 'Theirs', version: 4 });
    element = await page();

    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(nameInput(element).value).toBe('Theirs');
    expect(saveButton(element).disabled).toBe(true);
  });

  it('is read-only without edit access to the administration', async () => {
    create(ME);
    http.expectOne(TREE_URL).flush(TREE);
    const element = await page();

    expect(element.textContent).toContain('you can’t change them');
    expect(nameInput(element).readOnly).toBe(true);
    expect(element.querySelector('textarea')!.readOnly).toBe(true);
    expect(switches(element).every((s) => s.disabled)).toBe(true);
    expect(element.querySelector('button[type="submit"]')).toBeNull();
  });

  it('says why the tree can’t be loaded and tries again', async () => {
    create(EDITOR);
    http.expectOne(TREE_URL).error(new ProgressEvent('error'));
    let element = await page();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Can’t reach the Dulo server.',
    );
    element.querySelector<HTMLButtonElement>('.load-error button')!.click();
    TestBed.tick();
    http.expectOne(TREE_URL).flush(TREE);
    element = await page();

    expect(nameInput(element).value).toBe('The Smiths');
  });
});
