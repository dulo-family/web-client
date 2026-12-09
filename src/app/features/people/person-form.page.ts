import { Location } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChildren,
  Injector,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom, map } from 'rxjs';
import { API_BASE_URL, apiUrl } from '../../core/api/api';
import { ifMatch } from '../../core/api/if-match';
import { LocaleService } from '../../core/i18n/locale.service';
import { RecordLabels } from '../../core/records/record-labels';
import { RecordOptions } from '../../core/records/record-options';
import {
  NAME_PART_MAX_LENGTH,
  NOTES_MAX_LENGTH,
  NameType,
  PERSON_NAMES_MAX,
  PersonWithRelated,
  SEXES,
  Sex,
} from '../../core/records/records';
import { UnsavedChanges } from '../../core/unsaved/unsaved-changes';
import { action } from '../../ui/action/action';
import { Button } from '../../ui/button/button';
import { FormActions } from '../../ui/form-actions/form-actions';
import { InputField, SelectField } from '../../ui/filters/filters';
import { Loading } from '../../ui/loading/loading';
import { Page } from '../../ui/page/page';
import { ProblemAlert } from '../../ui/problem-alert/problem-alert';
import { injectReorderMotion } from '../../ui/reorder/reorder-motion';
import { TextField } from '../../ui/text-field/text-field';
import { FromPeopleList, peopleListParams } from './people-query';
import {
  DraftName,
  NamePart,
  PersonDraft,
  blankDraft,
  blankName,
  draftOf,
  nameValid,
  personRequest,
  sameDraft,
} from './person-form';

/**
 * A person's form: `/people/new` (`people: create`) creates one with `POST /people`,
 * `/people/:id/edit` (`people: edit`) saves one with `PUT /people/{id}` against the version it was
 * read at. The names editor holds a card per name, in order; the first is the one shown
 * everywhere. Sex is Female, Male or left empty (`unknown`). Leaving with unsaved changes asks
 * first; a save goes to the person's page.
 */
@Component({
  selector: 'dulo-person-form-page',
  imports: [
    Button,
    FormActions,
    InputField,
    Loading,
    Page,
    ProblemAlert,
    RouterLink,
    SelectField,
    TextField,
    TranslocoPipe,
  ],
  templateUrl: './person-form.page.html',
  styleUrl: './person-form.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonFormPage {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);
  private readonly labels = inject(RecordLabels);
  private readonly options = inject(RecordOptions);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  protected readonly namePartMaxLength = NAME_PART_MAX_LENGTH;
  protected readonly notesMaxLength = NOTES_MAX_LENGTH;
  protected readonly namesMax = PERSON_NAMES_MAX;

  /** The person's id; null for a new person. */
  protected readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id'))),
    { requireSync: true },
  );
  private readonly url = computed(() => {
    const id = this.id();
    return apiUrl(this.base, id ? `/people/${encodeURIComponent(id)}` : '/people');
  });

  /** The list's query, carried from the list (through the person's page), for the way back. */
  protected readonly listParams = peopleListParams(inject(Location).getState());
  protected readonly linkState: FromPeopleList | undefined = this.listParams
    ? { peopleList: this.listParams }
    : undefined;

  protected readonly person = httpResource<PersonWithRelated>(() =>
    this.id() ? this.url() : undefined,
  );
  /** The person as last read; null for a new person, and until they have loaded. */
  protected readonly current = computed(() =>
    this.person.hasValue() ? (this.person.value() ?? null) : null,
  );
  protected readonly loading = computed(() => this.id() !== null && this.current() === null);
  protected readonly loadError = computed(() =>
    this.current() === null ? (this.person.error() ?? null) : null,
  );

  /** The form as it started: the person as read, or a blank one. */
  private readonly saved = computed<PersonDraft>(() => {
    const person = this.current();
    return person ? draftOf(person) : blankDraft();
  });
  // The form's values start from the person, and start over whenever they are read again.
  protected readonly names = linkedSignal<readonly DraftName[]>(() => this.saved().names);
  protected readonly sex = linkedSignal<Sex>(() => this.saved().sex);
  protected readonly notes = linkedSignal(() => this.saved().notes);
  private readonly draft = computed<PersonDraft>(() => ({
    names: this.names(),
    sex: this.sex(),
    notes: this.notes(),
  }));

  protected readonly title = computed(() => {
    this.locale.active();
    if (this.id() === null) {
      return this.transloco.translate('person.new');
    }
    const person = this.current();
    return person ? this.labels.person(person) : this.transloco.translate('placeholder.personName');
  });

  /** Female and Male; `other`, which isn't offered, only while the person has it. */
  protected readonly sexes = computed(() =>
    this.options
      .sexes()
      .concat(
        this.saved().sex === 'other' && !SEXES.includes('other')
          ? [{ value: 'other', label: this.transloco.translate('records.sex.other') }]
          : [],
      ),
  );
  protected readonly nameTypes = computed(() => this.options.nameTypes());

  private readonly attempted = signal(false);
  /** Set once saved, so leaving for the person's page doesn't ask. */
  private readonly done = signal(false);
  protected readonly changed = computed(
    () => !this.done() && !this.loading() && !sameDraft(this.draft(), this.saved()),
  );
  protected readonly saveError = signal<unknown>(null);

  private readonly givenFields = viewChildren<InputField>('given');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly reorder = injectReorderMotion('.name-card');
  /** Where the last move took a name, for screen readers. */
  protected readonly moveStatus = signal('');

  constructor() {
    inject(UnsavedChanges).track(this.changed);
  }

  /** Whether the name's card shows that it needs a given name or a surname. */
  protected invalid(name: DraftName): boolean {
    return this.attempted() && !nameValid(name);
  }

  protected setPart(index: number, part: NamePart, value: string): void {
    this.names.update((names) => names.map((n, i) => (i === index ? { ...n, [part]: value } : n)));
  }

  protected setType(index: number, type: string): void {
    this.names.update((names) =>
      names.map((n, i) => (i === index ? { ...n, type: type as NameType } : n)),
    );
  }

  /** Adds an empty name at the end, and puts the focus in its given names. */
  protected addName(): void {
    if (this.names().length >= PERSON_NAMES_MAX) {
      return;
    }
    this.names.update((names) => [...names, blankName()]);
    afterNextRender(() => this.givenFields().at(-1)?.focus(), { injector: this.injector });
  }

  protected removeName(index: number): void {
    this.names.update((names) => names.filter((_, i) => i !== index));
  }

  /**
   * Moves the name one place up (`-1`) or down (`1`); the first is the one shown. The cards slide
   * to their new places, the moved one lights up, the focus stays on its button (or the other one,
   * at an end) and screen readers hear the new place.
   */
  protected moveName(index: number, by: -1 | 1): void {
    const to = index + by;
    const names = this.names();
    if (to < 0 || to >= names.length) {
      return;
    }
    const key = String(names[index].key);
    this.reorder(
      key,
      () => {
        const moved = [...names];
        [moved[index], moved[to]] = [moved[to], moved[index]];
        this.names.set(moved);
        this.moveStatus.set(
          this.transloco.translate('person.form.moved', { place: to + 1, count: moved.length }),
        );
      },
      () => {
        const card = this.host.nativeElement.querySelector(`.name-card[data-key="${key}"]`);
        const same = card?.querySelector<HTMLButtonElement>(`.tool[data-move="${by}"]`);
        const other = card?.querySelector<HTMLButtonElement>(`.tool[data-move="${-by}"]`);
        (same && !same.disabled ? same : other)?.focus();
      },
    );
  }

  protected setSex(sex: string): void {
    this.sex.set(sex as Sex);
  }

  protected readonly save = action(async () => {
    this.attempted.set(true);
    if (this.loading() || !this.names().every(nameValid)) {
      return;
    }
    const person = this.current();
    if (person && !this.changed()) {
      await this.leave(person.id);
      return;
    }
    this.saveError.set(null);
    const request = personRequest(this.draft());
    let saved: PersonWithRelated;
    try {
      saved = await firstValueFrom(
        person
          ? this.http.put<PersonWithRelated>(this.url(), request, {
              headers: ifMatch(person.version),
            })
          : this.http.post<PersonWithRelated>(this.url(), request),
      );
    } catch (error: unknown) {
      this.saveError.set(error);
      return;
    }
    this.done.set(true);
    await this.leave(saved.id);
  });

  protected submit(event: Event): void {
    event.preventDefault();
    void this.save();
  }

  /** Reads the person again, e.g. after someone else changed them: the form starts over. */
  protected reload(): void {
    this.saveError.set(null);
    this.attempted.set(false);
    this.person.reload();
  }

  /** To the person's page, in place of the form in the history. */
  private async leave(id: string): Promise<void> {
    await this.router.navigate(['/people', id], { state: this.linkState, replaceUrl: true });
  }
}
