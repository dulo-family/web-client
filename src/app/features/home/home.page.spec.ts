import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideI18nTesting } from '../../../testing/i18n';
import { API_BASE_URL } from '../../core/api/api';
import { HomePage } from './home.page';

const API = 'http://api.test/api/v1';

describe('HomePage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<HomePage>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(HomePage);
    TestBed.tick();
  });

  afterEach(() => http.verify());

  async function element(): Promise<HTMLElement> {
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the tree', async () => {
    http.expectOne(`${API}/tree`).flush({
      id: 't1',
      name: 'The Smiths',
      description: 'Since 1820',
      features: [],
      version: 0,
    });
    const page = await element();

    expect(page.querySelector('h1')?.textContent).toContain('The Smiths');
    expect(page.textContent).toContain('Since 1820');
  });

  it('says why the tree can’t be shown and tries again', async () => {
    http
      .expectOne(`${API}/tree`)
      .flush(
        { type: 'urn:dulo:problem:account-pending', status: 403 },
        { status: 403, statusText: 'Forbidden' },
      );
    const page = await element();

    expect(page.querySelector('[role=alert]')?.textContent).toContain(
      'waiting for an administrator’s approval',
    );
    page.querySelector('button')!.click();
    TestBed.tick();
    http.expectOne(`${API}/tree`).flush({ id: 't1', name: 'The Smiths', features: [], version: 1 });

    expect((await element()).querySelector('h1')?.textContent).toContain('The Smiths');
  });
});
