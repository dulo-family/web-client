import { TestBed } from '@angular/core/testing';
import { SearchField, SelectField } from './filters';

describe('filter fields', () => {
  it('labels the search, reports every keystroke and marks it while in use', async () => {
    const fixture = TestBed.createComponent(SearchField);
    fixture.componentRef.setInput('label', 'Name or email');
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector('input')!;

    expect(element.querySelector(`label[for="${input.id}"]`)?.textContent).toBe('Name or email');
    expect(element.classList.contains('is-active')).toBe(false);
    input.value = 'iv';
    input.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.value()).toBe('iv');

    fixture.componentRef.setInput('active', true);
    await fixture.whenStable();
    expect(element.classList.contains('is-active')).toBe(true);
  });

  it('shows the chosen option and reports a new choice', async () => {
    const fixture = TestBed.createComponent(SelectField);
    fixture.componentRef.setInput('label', 'Access level');
    fixture.componentRef.setInput('options', [
      { value: '', label: 'Any' },
      { value: 'editor', label: 'Editor' },
    ]);
    fixture.componentRef.setInput('value', 'editor');
    fixture.componentRef.setInput('active', true);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const select = element.querySelector('select')!;

    expect(element.querySelector(`label[for="${select.id}"]`)?.textContent).toBe('Access level');
    expect(select.value).toBe('editor');
    expect(element.classList.contains('is-active')).toBe(true);
    select.value = '';
    select.dispatchEvent(new Event('change'));
    expect(fixture.componentInstance.value()).toBe('');
  });
});
