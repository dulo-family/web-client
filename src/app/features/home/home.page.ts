import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { API_BASE_URL, Tree, apiUrl } from '../../core/api/api';
import { ProblemMessages } from '../../core/api/problem-messages';
import { LocaleService } from '../../core/i18n/locale.service';
import { Button } from '../../ui/button/button';

/** Placeholder home inside the shell: the tree's name and description. The real views come later. */
@Component({
  selector: 'dulo-home-page',
  imports: [Button, TranslocoPipe],
  templateUrl: './home.page.html',
  styleUrl: './home.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage {
  private readonly base = inject(API_BASE_URL);
  private readonly problems = inject(ProblemMessages);
  private readonly locale = inject(LocaleService);

  protected readonly tree = httpResource<Tree>(() => apiUrl(this.base, '/tree'));

  protected readonly treeValue = computed(() => (this.tree.hasValue() ? this.tree.value() : null));
  protected readonly treeError = computed(() => {
    this.locale.active();
    const error = this.tree.error();
    return error ? this.problems.message(error) : null;
  });
}
