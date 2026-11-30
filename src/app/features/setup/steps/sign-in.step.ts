import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AuthService } from '../../../core/auth/auth.service';
import { Button } from '../../../ui/button/button';
import { action } from '../../../ui/action/action';
import { Loading } from '../../../ui/loading/loading';
import { injectSetupAccount } from '../setup-account';
import { SetupStep } from '../setup-step';
import { SetupNavigator } from '../setup-navigator';
import { SetupDefaults } from '../setup-api';
import { SetupStore } from '../setup.store';

const RETURN_TO = '/setup/sign-in';

/** A sign-in option: the setup's defaults list them, with more than the buttons need. */
type Provider = Pick<SetupDefaults['identityProviders'][number], 'id' | 'displayName'>;

/** Signs in the person doing the setup, who becomes root. */
@Component({
  selector: 'dulo-sign-in-step',
  imports: [Button, Loading, SetupStep, TranslocoPipe],
  templateUrl: './sign-in.step.html',
  styleUrl: './steps.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignInStep {
  private readonly store = inject(SetupStore);
  private readonly navigator = inject(SetupNavigator);
  private readonly transloco = inject(TranslocoService);
  protected readonly auth = inject(AuthService);

  /**
   * From the setup's defaults, which the token step loaded before this step could open: no need
   * to ask the server again, also not after "Use another account".
   */
  protected readonly providers = computed<readonly Provider[]>(
    () => this.store.defaults()?.identityProviders ?? [],
  );
  protected readonly account = injectSetupAccount();

  protected readonly signIn = action(
    (provider: Provider) => this.auth.signIn(provider.id, RETURN_TO),
    { leavesPage: true },
  );
  /** Stays on this step: the sign-in options show again once signed out. */
  protected readonly useAnotherAccount = action(() => this.auth.signOutInPlace());
  protected readonly next = action(async () => {
    if (this.auth.signedIn()) {
      await this.navigator.next('sign-in');
    } else {
      this.store.stepError.set({
        step: 'sign-in',
        message: this.transloco.translate('setup.signIn.required'),
      });
    }
  });
}
