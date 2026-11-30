import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Loading } from './loading';

@Component({
  imports: [Loading],
  template: `<p [duloLoading]="loading()">Ada</p>`,
})
class Host {
  readonly loading = signal(true);
}

describe('Loading', () => {
  it('is blurred and busy while loading, then clears', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const p = (fixture.nativeElement as HTMLElement).querySelector('p')!;

    expect(p.classList).toContain('loadable');
    expect(p.classList).toContain('is-loading');
    expect(p.getAttribute('aria-busy')).toBe('true');

    fixture.componentInstance.loading.set(false);
    fixture.detectChanges();

    expect(p.classList).toContain('loadable');
    expect(p.classList).not.toContain('is-loading');
    expect(p.hasAttribute('aria-busy')).toBe(false);
  });
});
