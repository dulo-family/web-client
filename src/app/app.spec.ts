import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { provideI18nTesting } from '../testing/i18n';
import { App } from './app';

@Component({ template: '<p>page</p>' })
class Page {}

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideI18nTesting(), provideRouter([{ path: '**', component: Page }])],
    }).compileComponents();
  });

  it('shows the loading bar and the page, which brings its own controls', async () => {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/');
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('dulo-loading-bar')).not.toBeNull();
    expect(element.querySelector('header, [role=banner]')).toBeNull();
    expect(element.textContent).toContain('page');
  });
});
