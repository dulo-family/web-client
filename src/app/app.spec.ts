import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { provideI18nTesting } from '../testing/i18n';
import { App } from './app';

@Component({ template: '' })
class Page {}

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideI18nTesting(), provideRouter([{ path: '**', component: Page }])],
    }).compileComponents();
  });

  it('shows the language and theme controls above the page once the first page is there', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('header')).toBeNull();

    await TestBed.inject(Router).navigateByUrl('/');
    await fixture.whenStable();

    expect(element.querySelector('header dulo-language-menu')).not.toBeNull();
    expect(element.querySelector('header dulo-theme-toggle')).not.toBeNull();
    expect(element.querySelector('router-outlet')).not.toBeNull();
  });
});
