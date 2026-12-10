import { Location } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChildren,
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
import { RecordSearch } from '../../core/records/record-search';
import {
  CUSTOM_EVENT_TYPE_MAX_LENGTH,
  EVENT_PARTICIPANTS_MAX,
  EVENT_TYPES,
  EventWithRelated,
  NOTES_MAX_LENGTH,
  ParticipantRole,
} from '../../core/records/records';
import { UnsavedChanges } from '../../core/unsaved/unsaved-changes';
import { action } from '../../ui/action/action';
import { Button } from '../../ui/button/button';
import { DateDraft } from '../../ui/date-field/date-draft';
import { DateField } from '../../ui/date-field/date-field';
import { FormActions } from '../../ui/form-actions/form-actions';
import { InputField, SelectField } from '../../ui/filters/filters';
import { Loading } from '../../ui/loading/loading';
import { Page } from '../../ui/page/page';
import { ProblemAlert } from '../../ui/problem-alert/problem-alert';
import { PickerOption, PickerSearch, RecordPicker } from '../../ui/record-picker/record-picker';
import { injectReorderMotion } from '../../ui/reorder/reorder-motion';
import { TextField } from '../../ui/text-field/text-field';
import {
  DraftFamily,
  DraftParticipant,
  EventDraft,
  blankEventDraft,
  blankParticipant,
  eventDraftOf,
  eventFormProblems,
  eventFormValid,
  eventRequest,
  familyOffered,
  sameEventDraft,
  withFamily,
} from './event-form';
import { FromEventsList, eventsListParams } from './events-query';

/**
 * An event's form: `/events/new` (`events: create`) creates one with `POST /events`,
 * `/events/:id/edit` (`events: edit`) saves one with `PUT /events/{id}` against the version it was
 * read at. The type (no default; "Other" asks what happened), the date (`<dulo-date-field>`), the
 * place and, for the types a family can take part in, the family (pickers), the people (a card each, in order, with a role) and the
 * description. A family stands for its partners: picking one drops them from the people, and the
 * people's pickers grey them out. Leaving with unsaved changes asks first; a save goes to the
 * event's page.
 */
@Component({
  selector: 'dulo-event-form-page',
  imports: [
    Button,
    DateField,
    FormActions,
    InputField,
    Loading,
    Page,
    ProblemAlert,
    RecordPicker,
    RouterLink,
    SelectField,
    TextField,
    TranslocoPipe,
  ],
  templateUrl: './event-form.page.html',
  styleUrl: './event-form.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventFormPage {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);
  private readonly labels = inject(RecordLabels);
  private readonly options = inject(RecordOptions);
  private readonly search = inject(RecordSearch);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly customTypeMaxLength = CUSTOM_EVENT_TYPE_MAX_LENGTH;
  protected readonly descriptionMaxLength = NOTES_MAX_LENGTH;
  protected readonly peopleMax = EVENT_PARTICIPANTS_MAX;

  /** The event's id; null for a new event. */
  protected readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id'))),
    { requireSync: true },
  );
  private readonly url = computed(() => {
    const id = this.id();
    return apiUrl(this.base, id ? `/events/${encodeURIComponent(id)}` : '/events');
  });

  /** The list's query, carried from the list (through the event's page), for the way back. */
  protected readonly listParams = eventsListParams(inject(Location).getState());
  protected readonly linkState: FromEventsList | undefined = this.listParams
    ? { eventsList: this.listParams }
    : undefined;

  protected readonly event = httpResource<EventWithRelated>(() =>
    this.id() ? this.url() : undefined,
  );
  /** The event as last read; null for a new event, and until it has loaded. */
  protected readonly current = computed(() =>
    this.event.hasValue() ? (this.event.value() ?? null) : null,
  );
  protected readonly loading = computed(() => this.id() !== null && this.current() === null);
  protected readonly loadError = computed(() =>
    this.current() === null ? (this.event.error() ?? null) : null,
  );

  /** The form as it started: the event as read, or a blank one. */
  private readonly saved = computed<EventDraft>(() => {
    const event = this.current();
    if (!event) {
      return blankEventDraft();
    }
    const related = event.related;
    return eventDraftOf(event, related, {
      person: (id) => {
        const person = related.people[id];
        return person ? this.labels.person(person) : this.translate('records.hiddenPerson');
      },
      place: (id) => related.places[id]?.name ?? this.translate('event.hiddenPlace'),
      family: (id) => {
        const family = related.families[id];
        return family ? this.labels.family(family, related) : this.translate('event.hiddenFamily');
      },
    });
  });
  // The form starts from the event, and starts over whenever it is read again.
  protected readonly draft = linkedSignal<EventDraft>(() => this.saved());

  protected readonly title = computed(() => {
    this.locale.active();
    if (this.id() === null) {
      return this.transloco.translate('event.new');
    }
    const event = this.current();
    return event ? this.labels.eventType(event) : this.transloco.translate('placeholder.eventType');
  });

  protected readonly types = computed(() => this.options.eventTypes());
  protected readonly roles = computed(() => this.options.participantRoles());

  private readonly attempted = signal(false);
  protected readonly tried = this.attempted.asReadonly();
  /** Set once saved, so leaving for the event's page doesn't ask. */
  private readonly done = signal(false);
  protected readonly changed = computed(
    () => !this.done() && !this.loading() && !sameEventDraft(this.draft(), this.saved()),
  );
  protected readonly saveError = signal<unknown>(null);

  /** What is wrong, shown once a save was tried. */
  protected readonly problems = computed(() => {
    const problems = eventFormProblems(this.draft());
    return this.attempted()
      ? problems
      : {
          type: false,
          customType: false,
          date: false,
          family: false,
          people: [] as readonly number[],
        };
  });
  /** Whether the form offers a family: not for an event about one person (a birth, a death). */
  protected readonly familyShown = computed(() => familyOffered(this.draft()));

  /** The family's partners, who take part through it. */
  private readonly partners = computed(() => new Set(this.draft().family?.partners ?? []));

  private readonly pickers = viewChildren<RecordPicker>('personPicker');
  private readonly reorder = injectReorderMotion('.person-card');
  /** Where the last move took someone, for screen readers. */
  protected readonly moveStatus = signal('');

  protected readonly searchPlaces: PickerSearch = (text) => this.search.places(text);
  protected readonly searchFamilies: PickerSearch = (text) => this.search.families(text);
  /** Each card's search, kept so the pickers don't search again on every change. */
  private readonly peopleSearches = new Map<number, PickerSearch>();

  constructor() {
    inject(UnsavedChanges).track(this.changed);
  }

  /**
   * The people a card's picker offers: everyone, but those already in another card and the
   * family's partners greyed, with the reason.
   */
  protected searchPeople(key: number): PickerSearch {
    let search = this.peopleSearches.get(key);
    if (!search) {
      search = (text) =>
        this.search.people(text, (id) => {
          if (this.partners().has(id)) {
            return this.translate('event.form.throughFamily');
          }
          const taken = this.draft().participants.some((p) => p.key !== key && p.person?.id === id);
          return taken ? this.translate('event.form.alreadyIn') : null;
        });
      this.peopleSearches.set(key, search);
    }
    return search;
  }

  protected setType(type: string): void {
    const known = EVENT_TYPES.find((t) => t === type) ?? null;
    this.draft.update((draft) => ({ ...draft, type: known }));
  }

  protected setCustomType(customType: string): void {
    this.draft.update((draft) => ({ ...draft, customType }));
  }

  protected setDate(date: DateDraft): void {
    this.draft.update((draft) => ({ ...draft, date }));
  }

  protected setPlace(place: PickerOption | null): void {
    this.draft.update((draft) => ({ ...draft, place }));
  }

  /** Picks the family; its partners leave the people, since they take part through it. */
  protected setFamily(option: PickerOption | null): void {
    const family = option as DraftFamily | null;
    this.draft.update((draft) => withFamily(draft, family?.partners ? family : null));
  }

  protected setDescription(description: string): void {
    this.draft.update((draft) => ({ ...draft, description }));
  }

  protected setPerson(index: number, person: PickerOption | null): void {
    this.updateParticipant(index, (p) => ({ ...p, person }));
  }

  protected setRole(index: number, role: string): void {
    this.updateParticipant(index, (p) => ({ ...p, role: role as ParticipantRole }));
  }

  /** Adds an empty card at the end, and puts the focus in its person. */
  protected addPerson(): void {
    if (this.draft().participants.length >= EVENT_PARTICIPANTS_MAX) {
      return;
    }
    this.draft.update((draft) => ({
      ...draft,
      participants: [...draft.participants, blankParticipant()],
    }));
    afterNextRender(() => this.pickers().at(-1)?.focus(), { injector: this.injector });
  }

  protected removePerson(index: number): void {
    this.draft.update((draft) => ({
      ...draft,
      participants: draft.participants.filter((_, i) => i !== index),
    }));
  }

  /**
   * Moves someone one place up (`-1`) or down (`1`), as names move on a person's form: the cards
   * slide, the moved one lights up, the focus stays on its button and screen readers hear where.
   */
  protected movePerson(index: number, by: -1 | 1): void {
    const to = index + by;
    const people = this.draft().participants;
    if (to < 0 || to >= people.length) {
      return;
    }
    const key = String(people[index].key);
    this.reorder(
      key,
      () => {
        const moved = [...people];
        [moved[index], moved[to]] = [moved[to], moved[index]];
        this.draft.update((draft) => ({ ...draft, participants: moved }));
        this.moveStatus.set(
          this.transloco.translate('event.form.moved', { place: to + 1, count: moved.length }),
        );
      },
      () => {
        const card = this.host.nativeElement.querySelector(`.person-card[data-key="${key}"]`);
        const same = card?.querySelector<HTMLButtonElement>(`.tool[data-move="${by}"]`);
        const other = card?.querySelector<HTMLButtonElement>(`.tool[data-move="${-by}"]`);
        (same && !same.disabled ? same : other)?.focus();
      },
    );
  }

  protected missingPerson(person: DraftParticipant): boolean {
    return this.problems().people.includes(person.key);
  }

  protected readonly save = action(async () => {
    this.attempted.set(true);
    if (this.loading() || !eventFormValid(eventFormProblems(this.draft()))) {
      this.focusFirstProblem();
      return;
    }
    const event = this.current();
    if (event && !this.changed()) {
      await this.leave(event.id);
      return;
    }
    this.saveError.set(null);
    const request = eventRequest(this.draft());
    let saved: EventWithRelated;
    try {
      saved = await firstValueFrom(
        event
          ? this.http.put<EventWithRelated>(this.url(), request, {
              headers: ifMatch(event.version),
            })
          : this.http.post<EventWithRelated>(this.url(), request),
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

  /** Reads the event again, e.g. after someone else changed it: the form starts over. */
  protected reload(): void {
    this.saveError.set(null);
    this.attempted.set(false);
    this.event.reload();
  }

  private updateParticipant(
    index: number,
    change: (participant: DraftParticipant) => DraftParticipant,
  ): void {
    this.draft.update((draft) => ({
      ...draft,
      participants: draft.participants.map((p, i) => (i === index ? change(p) : p)),
    }));
  }

  /** After a save that can't go: the focus goes to the first field marked as wrong. */
  private focusFirstProblem(): void {
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLElement>('[aria-invalid="true"], .invalid input')
          ?.focus(),
      { injector: this.injector },
    );
  }

  /** To the event's page, in place of the form in the history. */
  private async leave(id: string): Promise<void> {
    await this.router.navigate(['/events', id], { state: this.linkState, replaceUrl: true });
  }

  private translate(key: string): string {
    this.locale.active();
    return this.transloco.translate(key);
  }
}
