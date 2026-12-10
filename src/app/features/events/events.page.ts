import { Location } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { API_BASE_URL, apiUrl } from '../../core/api/api';
import { queryChanger } from '../../core/api/list-address';
import { pagedList } from '../../core/api/paged-list';
import { CurrentUser } from '../../core/auth/current-user';
import { LocaleService } from '../../core/i18n/locale.service';
import { mainPeople } from '../../core/records/events';
import { RecordLabels } from '../../core/records/record-labels';
import { RecordOptions } from '../../core/records/record-options';
import { RecordSearch } from '../../core/records/record-search';
import {
  EVENT_TYPES,
  EventPage,
  PersonWithRelated,
  PlaceWithRelated,
} from '../../core/records/records';
import { Button } from '../../ui/button/button';
import { SelectField, SelectOption } from '../../ui/filters/filters';
import { Loading } from '../../ui/loading/loading';
import { Page } from '../../ui/page/page';
import { ProblemAlert } from '../../ui/problem-alert/problem-alert';
import { PickerOption, PickerSearch, RecordPicker } from '../../ui/record-picker/record-picker';
import {
  DEFAULT_ORDER,
  EVENT_ORDERS,
  EventsQuery,
  deletedEvent,
  eventsQueryParams,
  eventsRequestParams,
  fromEventsList,
  isFiltered,
  isOrdered,
  readEventsQuery,
  sameEventsQuery,
} from './events-query';

/** An event as the list shows it; `placeholder` rows give the list its shape while it loads. */
interface EventRow {
  readonly id: string;
  /** The date as it's read; null when the event has none. */
  readonly date: string | null;
  readonly type: string;
  /** The people it is about ("A & B"), and where it happened ("Lyon, France"). */
  readonly facts: readonly string[];
  readonly placeholder: boolean;
}

/**
 * Events: every event in the family tree, by date (undated ones last) or by when they were added,
 * a page at a time. The address holds the filters (a person, with the events of the families they
 * are a partner in; a place, that place only; a type) and the order. Each row has the date, the
 * type (a link to the event's page), the people it is about and the place. "New event" (`events:
 * create`) leads to the form. After a deletion, a line says which event.
 */
@Component({
  selector: 'dulo-events-page',
  imports: [
    Button,
    Loading,
    Page,
    ProblemAlert,
    RecordPicker,
    RouterLink,
    SelectField,
    TranslocoPipe,
  ],
  templateUrl: './events.page.html',
  styleUrl: './events.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventsPage {
  private readonly base = inject(API_BASE_URL);
  private readonly route = inject(ActivatedRoute);
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);
  private readonly labels = inject(RecordLabels);
  private readonly options = inject(RecordOptions);
  private readonly search = inject(RecordSearch);
  private readonly currentUser = inject(CurrentUser);

  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly query = computed(() => readEventsQuery(this.params()), {
    equal: sameEventsQuery,
  });

  /** Which event was just deleted ("Birth, May 3, 1890"), when its page came back here. */
  protected readonly deleted = deletedEvent(inject(Location).getState());
  protected readonly creatable = computed(() => this.currentUser.can('events', 'create'));
  /** The list's query, carried along to an event's page for its link back. */
  protected readonly linkState = computed(() => fromEventsList(this.params()));

  protected readonly list = pagedList<EventPage>(() => ({
    url: apiUrl(this.base, '/events'),
    params: eventsRequestParams(this.query()),
  }));

  protected readonly loading = computed(() => this.list.loading());
  protected readonly loadError = computed(() => (this.loading() ? null : this.list.error()));

  protected readonly rows = computed<readonly EventRow[]>(() => {
    this.locale.active();
    const pages = this.list.pages();
    if (pages.length === 0) {
      return this.loading() ? this.placeholderRows() : [];
    }
    return pages.flatMap((page) =>
      page.items.map((event) => {
        const people = mainPeople(event, page.related)
          .map((id) => {
            const person = page.related.people[id];
            return person ? this.labels.person(person) : this.translate('records.hiddenPerson');
          })
          .join(' & ');
        const place = event.place ? page.related.places[event.place] : undefined;
        const larger = place?.enclosedBy ? page.related.places[place.enclosedBy] : undefined;
        return {
          id: event.id,
          date: event.date ? this.labels.date(event.date) : null,
          type: this.labels.eventType(event),
          facts: [
            people,
            place ? [place.name, larger?.name].filter(Boolean).join(', ') : '',
          ].filter(Boolean),
          placeholder: false,
        };
      }),
    );
  });

  protected readonly total = computed(() => this.list.pages().at(-1)?.total ?? null);
  protected readonly shown = computed(() =>
    this.list.pages().reduce((count, page) => count + page.items.length, 0),
  );

  protected readonly filtered = computed(() => isFiltered(this.query()));
  protected readonly ordered = computed(() => isOrdered(this.query()));
  protected readonly anyFilterOn = computed(() => this.filtered() || this.ordered());

  protected readonly typeOptions = computed<readonly SelectOption[]>(() => [
    { value: '', label: this.translate('events.type.all') },
    ...this.options.eventTypes(),
  ]);
  protected readonly orderOptions = computed<readonly SelectOption[]>(() => {
    this.locale.active();
    return EVENT_ORDERS.map(({ sort, order }) => ({
      value: `${sort}-${order}`,
      label: this.transloco.translate('events.order.option', { sort, order }),
    }));
  });
  protected readonly orderValue = computed(() => `${this.query().sort}-${this.query().order}`);

  // The person and the place filtered by, as their pickers show them: as picked, or read by id
  // when the list opens with them in its address.
  private readonly pickedPerson = signal<PickerOption | null>(null);
  private readonly pickedPlace = signal<PickerOption | null>(null);
  private readonly personRead = httpResource<PersonWithRelated>(() => {
    const id = this.query().person;
    return id && this.pickedPerson()?.id !== id
      ? apiUrl(this.base, `/people/${encodeURIComponent(id)}`)
      : undefined;
  });
  private readonly placeRead = httpResource<PlaceWithRelated>(() => {
    const id = this.query().place;
    return id && this.pickedPlace()?.id !== id
      ? apiUrl(this.base, `/places/${encodeURIComponent(id)}`)
      : undefined;
  });
  protected readonly person = computed<PickerOption | null>(() => {
    const id = this.query().person;
    if (!id) {
      return null;
    }
    const picked = this.pickedPerson();
    if (picked?.id === id) {
      return picked;
    }
    const read = this.personRead.hasValue() ? this.personRead.value() : null;
    return {
      id,
      label:
        read?.id === id
          ? this.labels.person(read)
          : this.translate(
              this.personRead.error() ? 'records.hiddenPerson' : 'placeholder.personName',
            ),
      detail: '',
    };
  });
  protected readonly place = computed<PickerOption | null>(() => {
    const id = this.query().place;
    if (!id) {
      return null;
    }
    const picked = this.pickedPlace();
    if (picked?.id === id) {
      return picked;
    }
    const read = this.placeRead.hasValue() ? this.placeRead.value() : null;
    return {
      id,
      label: read?.id === id ? read.name : this.translate('placeholder.placeName'),
      detail: '',
    };
  });

  protected readonly searchPeople: PickerSearch = (text) => this.search.people(text);
  protected readonly searchPlaces: PickerSearch = (text) => this.search.places(text);

  private readonly changeQuery = queryChanger();

  protected filterByPerson(option: PickerOption | null): void {
    this.pickedPerson.set(option);
    this.change({ person: option?.id ?? null });
  }

  protected filterByPlace(option: PickerOption | null): void {
    this.pickedPlace.set(option);
    this.change({ place: option?.id ?? null });
  }

  protected filterByType(value: string): void {
    this.change({ type: EVENT_TYPES.find((type) => type === value) ?? null });
  }

  protected orderBy(value: string): void {
    const order = EVENT_ORDERS.find((known) => `${known.sort}-${known.order}` === value);
    if (order) {
      this.change(order);
    }
  }

  /** Drops the filters and goes back to the default order. */
  protected clearFilters(): void {
    this.change({ person: null, place: null, type: null, ...DEFAULT_ORDER });
  }

  private change(change: Partial<EventsQuery>): void {
    this.changeQuery(eventsQueryParams(change));
  }

  private placeholderRows(): readonly EventRow[] {
    const type = this.translate('placeholder.eventType');
    const date = this.translate('placeholder.eventDate');
    const facts = [this.translate('placeholder.personName')];
    return [1, 2, 3].map((n) => ({ id: `placeholder-${n}`, date, type, facts, placeholder: true }));
  }

  private translate(key: string): string {
    this.locale.active();
    return this.transloco.translate(key);
  }
}
