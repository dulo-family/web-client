import { HttpClient, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { TranslocoPipe, translateSignal } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import {
  API_BASE_URL,
  TREE_DESCRIPTION_MAX_LENGTH,
  TREE_NAME_MAX_LENGTH,
  Tree,
  TreeChange,
  apiUrl,
} from '../../../core/api/api';
import { ifMatch } from '../../../core/api/if-match';
import { CurrentUser } from '../../../core/auth/current-user';
import { UnsavedChanges } from '../../../core/unsaved/unsaved-changes';
import { action } from '../../../ui/action/action';
import { Button } from '../../../ui/button/button';
import { FormActions } from '../../../ui/form-actions/form-actions';
import { Loading } from '../../../ui/loading/loading';
import { Page } from '../../../ui/page/page';
import { ProblemAlert } from '../../../ui/problem-alert/problem-alert';
import { TextField } from '../../../ui/text-field/text-field';
import { Toggle } from '../../../ui/toggle/toggle';

/** A feature's switch: a real one, or a placeholder while the tree loads. */
interface FeatureRow {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly locked: boolean;
}

/** The shape of the feature list while it loads. */
const PLACEHOLDER_FEATURES: readonly FeatureRow[] = [1, 2, 3].map((n) => ({
  key: `placeholder-${n}`,
  name: 'placeholder.featureName',
  description: 'placeholder.featureDescription',
  locked: false,
}));

/** Can't be switched off, so it isn't shown. */
const ALWAYS_ON = 'administration';

/**
 * Administration → Tree settings: the tree's name, description and features, saved together with
 * `PATCH /tree` against the version they were read at. Read-only without `administration: edit`.
 * Leaving with unsaved changes asks first.
 */
@Component({
  selector: 'dulo-tree-settings-page',
  imports: [Button, FormActions, Loading, Page, ProblemAlert, TextField, Toggle, TranslocoPipe],
  templateUrl: './tree-settings.page.html',
  styleUrl: './tree-settings.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TreeSettingsPage {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly nameRequired = translateSignal('admin.tree.nameRequired');
  private readonly attempted = signal(false);
  /** The version the last save made, to say it was saved until something changes. */
  private readonly savedVersion = signal<number | null>(null);

  protected readonly nameMaxLength = TREE_NAME_MAX_LENGTH;
  protected readonly descriptionMaxLength = TREE_DESCRIPTION_MAX_LENGTH;

  protected readonly tree = httpResource<Tree>(() => apiUrl(this.base, '/tree'));
  /** The tree as last read or saved; null until it has loaded. */
  protected readonly current = computed(() => (this.tree.hasValue() ? this.tree.value() : null));
  protected readonly loading = computed(() => this.tree.isLoading());
  /** Why the tree couldn't be loaded, while there's nothing to show. */
  protected readonly loadError = computed(() =>
    this.current() ? null : (this.tree.error() ?? null),
  );
  private readonly user = inject(CurrentUser);
  protected readonly editable = computed(() => this.user.can('administration', 'edit'));

  // The form's values start from the tree, and start over whenever it is read or saved again.
  protected readonly name = linkedSignal(() => this.current()?.name ?? '');
  protected readonly description = linkedSignal(() => this.current()?.description ?? '');
  protected readonly enabled = linkedSignal<Readonly<Record<string, boolean>>>(() =>
    Object.fromEntries((this.current()?.features ?? []).map((f) => [f.key, f.enabled])),
  );

  protected readonly features = computed<readonly FeatureRow[]>(() => {
    const tree = this.current();
    if (!tree) {
      return PLACEHOLDER_FEATURES;
    }
    return tree.features
      .filter((feature) => feature.key !== ALWAYS_ON)
      .map((feature) => ({
        key: feature.key,
        name: `feature.${feature.key}.name`,
        description: `feature.${feature.key}.description`,
        locked: feature.locked,
      }));
  });

  protected readonly nameValid = computed(() => {
    const length = this.name().trim().length;
    return length >= 1 && length <= TREE_NAME_MAX_LENGTH;
  });
  protected readonly nameError = computed(() =>
    this.attempted() && !this.nameValid() ? this.nameRequired() : null,
  );
  /** Whether the form differs from the tree as last read or saved. */
  protected readonly changed = computed(() => {
    const tree = this.current();
    if (!tree) {
      return false;
    }
    const enabled = this.enabled();
    return (
      this.name().trim() !== tree.name ||
      this.description().trim() !== (tree.description ?? '') ||
      tree.features.some((feature) => (enabled[feature.key] ?? false) !== feature.enabled)
    );
  });
  protected readonly saved = computed(
    () =>
      !this.changed() &&
      this.savedVersion() !== null &&
      this.savedVersion() === this.current()?.version,
  );
  protected readonly saveError = signal<unknown>(null);

  constructor() {
    inject(UnsavedChanges).track(this.changed);
  }

  protected readonly save = action(async () => {
    this.attempted.set(true);
    const tree = this.current();
    if (!tree || !this.changed() || !this.nameValid()) {
      return;
    }
    this.saveError.set(null);
    const enabled = this.enabled();
    const change: TreeChange = {
      name: this.name().trim(),
      description: this.description().trim(),
      enabledFeatures: tree.features.filter((f) => enabled[f.key]).map((f) => f.key),
    };
    try {
      const saved = await firstValueFrom(
        this.http.patch<Tree>(apiUrl(this.base, '/tree'), change, {
          headers: ifMatch(tree.version),
        }),
      );
      this.savedVersion.set(saved.version);
      this.tree.set(saved);
    } catch (error: unknown) {
      this.saveError.set(error);
    }
  });

  protected setFeature(key: string, enabled: boolean): void {
    this.enabled.update((features) => ({ ...features, [key]: enabled }));
  }

  protected submit(event: Event): void {
    event.preventDefault();
    void this.save();
  }

  /** Reads the tree again, e.g. after someone else changed it: the form starts over from it. */
  protected reload(): void {
    this.saveError.set(null);
    this.attempted.set(false);
    this.tree.reload();
  }
}
