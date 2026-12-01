import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideI18nTesting } from '../../../../testing/i18n';
import { API_BASE_URL } from '../../../core/api/api';
import { CLIENT_VERSION, isRelease } from '../../../core/version';
import { AboutPage, CLIENT_REPOSITORY, LICENSE_URL, SERVER_REPOSITORY } from './about.page';

const SERVER_URL = 'http://api.test/api/v1/server';

describe('AboutPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<AboutPage>;

  function create(clientVersion?: string): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
        ...(clientVersion ? [{ provide: CLIENT_VERSION, useValue: clientVersion }] : []),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AboutPage);
    TestBed.tick();
  }

  afterEach(() => http.verify());

  async function page(): Promise<HTMLElement> {
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (page: HTMLElement, id: string) =>
    page.querySelector(`[data-testid="${id}"]`)!.textContent!.trim();
  const links = (page: HTMLElement) =>
    [...page.querySelectorAll<HTMLAnchorElement>('a')].map((link) => link.href);

  it('shows both versions and links to their releases and the license', async () => {
    create('0.3.0');
    TestBed.tick();
    let element = fixture.nativeElement as HTMLElement;

    expect(text(element, 'client-version')).toBe('0.3.0');
    expect(element.querySelector('[data-testid="server-version"]')!.getAttribute('aria-busy')).toBe(
      'true',
    );

    http.expectOne(SERVER_URL).flush({ version: '0.5.1' });
    element = await page();

    expect(text(element, 'server-version')).toBe('0.5.1');
    expect(links(element)).toEqual([
      `${CLIENT_REPOSITORY}/tree/v0.3.0`,
      `${SERVER_REPOSITORY}/tree/v0.5.1`,
      LICENSE_URL,
    ]);
    for (const link of element.querySelectorAll('a')) {
      expect(link.target).toBe('_blank');
      expect(link.rel).toBe('noopener noreferrer');
    }
  });

  it('says dev for a development build and links to the repositories', async () => {
    create();
    http.expectOne(SERVER_URL).flush({ version: 'unknown' });
    const element = await page();

    expect(text(element, 'client-version')).toBe('dev');
    expect(text(element, 'server-version')).toBe('unknown');
    expect(links(element).slice(0, 2)).toEqual([CLIENT_REPOSITORY, SERVER_REPOSITORY]);
  });

  it('says why the server version is missing and asks again on Try again', async () => {
    create('0.3.0');
    http.expectOne(SERVER_URL).flush(null, { status: 0, statusText: 'Unknown Error' });
    let element = await page();

    expect(text(element, 'server-version')).toBe('–');
    expect(element.querySelector('[role="alert"]')).not.toBeNull();

    element.querySelector<HTMLButtonElement>('.load-error button')!.click();
    TestBed.tick();
    http.expectOne(SERVER_URL).flush({ version: '0.5.1' });
    element = await page();

    expect(text(element, 'server-version')).toBe('0.5.1');
    expect(element.querySelector('[role="alert"]')).toBeNull();
  });
});

describe('isRelease', () => {
  it('is true for released versions only', () => {
    expect(isRelease('0.5.1')).toBe(true);
    expect(isRelease('12.0.10')).toBe(true);
    expect(isRelease('dev')).toBe(false);
    expect(isRelease('unknown')).toBe(false);
    expect(isRelease('0.6.0-SNAPSHOT')).toBe(false);
  });
});
