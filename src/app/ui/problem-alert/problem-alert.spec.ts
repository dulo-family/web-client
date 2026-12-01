import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideI18nTesting } from '../../../testing/i18n';
import { ProblemAlert } from './problem-alert';

function error(type: string, status: number): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: { type: `urn:dulo:problem:${type}`, status } });
}

describe('ProblemAlert', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideI18nTesting()] }));

  async function render(problem: unknown) {
    const fixture = TestBed.createComponent(ProblemAlert);
    fixture.componentRef.setInput('error', problem);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('shows the problem’s message without a button', async () => {
    const { element } = await render(error('forbidden', 403));

    expect(element.querySelector('[role="alert"]')?.textContent).toBe(
      'You don’t have permission to do this.',
    );
    expect(element.querySelector('button')).toBeNull();
  });

  it('offers Reload when someone else changed the record', async () => {
    const { fixture, element } = await render(error('concurrent-modification', 412));
    const reload = vi.fn();
    fixture.componentInstance.reload.subscribe(reload);

    element.querySelector('button')!.click();

    expect(reload).toHaveBeenCalledOnce();
  });
});
