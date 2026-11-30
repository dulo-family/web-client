import { TestBed } from '@angular/core/testing';
import { Wordmark } from './wordmark';
import { WORDMARK_VIEW_BOX } from './wordmark-path';

describe('Wordmark', () => {
  it('is one image named Dulo, with the logo and the outlined text', () => {
    const fixture = TestBed.createComponent(Wordmark);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.getAttribute('role')).toBe('img');
    expect(host.getAttribute('aria-label')).toBe('Dulo');
    expect(host.querySelector('dulo-logo svg')?.getAttribute('aria-hidden')).toBe('true');
    const text = host.querySelector('svg.text')!;
    expect(text.getAttribute('aria-hidden')).toBe('true');
    expect(text.getAttribute('viewBox')).toBe(WORDMARK_VIEW_BOX);
    expect(text.querySelector('path')?.getAttribute('d')).toMatch(/^M/);
  });
});
