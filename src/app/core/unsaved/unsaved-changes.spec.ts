import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideI18nTesting } from '../../../testing/i18n';
import { ConfirmDialog } from '../../ui/dialog/confirm-dialog';
import { UnsavedChanges, unsavedChangesGuard } from './unsaved-changes';

const changed = signal(false);

@Component({ template: '<p>form</p>' })
class FormPage {
  constructor() {
    inject(UnsavedChanges).track(changed);
  }
}

@Component({ template: '<p>other</p>' })
class OtherPage {}

describe('UnsavedChanges', () => {
  const confirm = vi.fn<(options: unknown) => Promise<boolean>>();
  let unsaved: UnsavedChanges;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    changed.set(false);
    confirm.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideI18nTesting(),
        { provide: ConfirmDialog, useValue: { confirm } },
        provideRouter([
          { path: 'form', component: FormPage, canDeactivate: [unsavedChangesGuard] },
          { path: 'other', component: OtherPage },
        ]),
      ],
    });
    unsaved = TestBed.inject(UnsavedChanges);
    harness = await RouterTestingHarness.create('/form');
  });

  function unload(): BeforeUnloadEvent {
    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
    window.dispatchEvent(event);
    return event;
  }

  it('lets the page go without changes, without asking', async () => {
    await harness.navigateByUrl('/other');

    expect(TestBed.inject(Router).url).toBe('/other');
    expect(confirm).not.toHaveBeenCalled();
    expect(unload().defaultPrevented).toBe(false);
  });

  it('asks before leaving a page with changes, and stays when told to', async () => {
    changed.set(true);
    confirm.mockResolvedValue(false);

    await harness.navigateByUrl('/other');

    expect(TestBed.inject(Router).url).toBe('/form');
    expect(confirm).toHaveBeenCalledWith({
      title: 'Discard your changes?',
      message: 'You have changes that aren’t saved yet. If you leave now, they’re lost.',
      confirm: 'Discard changes',
      cancel: 'Keep editing',
    });
  });

  it('leaves when the changes may go, and stops counting the page', async () => {
    changed.set(true);
    confirm.mockResolvedValue(true);

    await harness.navigateByUrl('/other');

    expect(TestBed.inject(Router).url).toBe('/other');
    expect(unsaved.any()).toBe(false);
  });

  it('has the browser ask before the app is left with changes', () => {
    changed.set(true);

    expect(unload().defaultPrevented).toBe(true);
  });

  it('doesn’t have the browser ask again once leaving the app was confirmed', async () => {
    changed.set(true);
    confirm.mockResolvedValue(true);

    await expect(unsaved.confirmLeave()).resolves.toBe(true);

    expect(unload().defaultPrevented).toBe(false);
  });
});
