import { Location } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { map } from 'rxjs';
import { API_BASE_URL, apiUrl } from '../../core/api/api';
import { CurrentUser } from '../../core/auth/current-user';
import { LocaleService } from '../../core/i18n/locale.service';
import { RecordDeletion } from '../../core/records/delete-record';
import { RecordLabels } from '../../core/records/record-labels';
import { PersonWithRelated, nameLabel } from '../../core/records/records';
import { action } from '../../ui/action/action';
import { Button } from '../../ui/button/button';
import { Loading } from '../../ui/loading/loading';
import { Page } from '../../ui/page/page';
import { ProblemAlert } from '../../ui/problem-alert/problem-alert';
import { FromPeopleList, PersonDeleted, peopleListParams } from './people-query';

/** A name as the page lists it. */
interface NameRow {
  readonly text: string;
  readonly type: string;
  readonly nickname: string | null;
}

/**
 * A person (`/people/:id`): their names (the first, shown everywhere, tagged), sex and notes,
 * read-only. Edit leads to the form (`people: edit`); Delete (`people: delete`) runs the shared
 * delete flow and goes back to the list, which says who was deleted.
 */
@Component({
  selector: 'dulo-person-page',
  imports: [Button, Loading, Page, ProblemAlert, RouterLink, TranslocoPipe],
  templateUrl: './person.page.html',
  styleUrl: './person.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonPage {
  private readonly base = inject(API_BASE_URL);
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);
  private readonly labels = inject(RecordLabels);
  private readonly deletion = inject(RecordDeletion);
  private readonly currentUser = inject(CurrentUser);
  private readonly router = inject(Router);

  private readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id') ?? '')),
    { requireSync: true },
  );
  private readonly url = computed(() =>
    apiUrl(this.base, `/people/${encodeURIComponent(this.id())}`),
  );

  /** The list's query when the page was opened from it, so the link back returns to the same list. */
  protected readonly listParams = peopleListParams(inject(Location).getState());
  /** Carried on to the form, so its way back still knows the list. */
  protected readonly linkState: FromPeopleList | undefined = this.listParams
    ? { peopleList: this.listParams }
    : undefined;

  protected readonly person = httpResource<PersonWithRelated>(() => this.url());
  protected readonly current = computed(() =>
    this.person.hasValue() ? this.person.value() : null,
  );
  protected readonly loading = computed(() => this.current() === null);
  protected readonly loadError = computed(() =>
    this.current() === null ? (this.person.error() ?? null) : null,
  );

  protected readonly name = computed(() => {
    this.locale.active();
    const person = this.current();
    return person ? this.labels.person(person) : this.transloco.translate('placeholder.personName');
  });
  /** The sex, unless it isn't known. */
  protected readonly sex = computed(() => {
    this.locale.active();
    const person = this.current();
    if (!person) {
      return this.transloco.translate('records.sex.female');
    }
    return person.sex === 'unknown' ? null : this.transloco.translate(`records.sex.${person.sex}`);
  });
  protected readonly names = computed<readonly NameRow[]>(() => {
    this.locale.active();
    const person = this.current();
    if (!person) {
      return [
        {
          text: this.transloco.translate('placeholder.personName'),
          type: this.transloco.translate('records.nameType.birth'),
          nickname: null,
        },
      ];
    }
    return person.names.map((name) => ({
      text: nameLabel(name) || this.transloco.translate('records.unnamedPerson'),
      type: this.transloco.translate(`records.nameType.${name.type}`),
      nickname: name.nickname?.trim() || null,
    }));
  });
  protected readonly notes = computed(() => this.current()?.notes?.trim() || null);

  protected readonly editable = computed(() => this.currentUser.can('people', 'edit'));
  protected readonly deletable = computed(() => this.currentUser.can('people', 'delete'));

  protected readonly deleteError = signal<unknown>(null);

  protected readonly remove = action(async () => {
    const person = this.current();
    if (!person) {
      return;
    }
    this.deleteError.set(null);
    const name = this.labels.person(person);
    try {
      const deleted = await this.deletion.delete({
        type: 'person',
        id: person.id,
        url: this.url(),
        version: person.version,
        label: name,
      });
      if (!deleted) {
        return;
      }
      const state: PersonDeleted = { deletedPerson: { name, unlinked: deleted.unlinked } };
      // The person's page is gone, so it leaves the history too.
      await this.router.navigate(['/people'], {
        queryParams: this.listParams,
        state,
        replaceUrl: true,
      });
    } catch (error: unknown) {
      this.deleteError.set(error);
    }
  });

  /** Reads the person again, e.g. after someone else changed them. */
  protected reload(): void {
    this.deleteError.set(null);
    this.person.reload();
  }
}
