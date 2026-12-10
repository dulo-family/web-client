import { Location } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { map } from 'rxjs';
import { API_BASE_URL, apiUrl } from '../../core/api/api';
import { pagedList } from '../../core/api/paged-list';
import { CurrentUser } from '../../core/auth/current-user';
import { LocaleService } from '../../core/i18n/locale.service';
import { RecordDeletion } from '../../core/records/delete-record';
import { familyPartners } from '../../core/records/events';
import { RecordLabels } from '../../core/records/record-labels';
import { placeChain } from '../../core/records/places';
import {
  EventPage,
  PlacePage as PlaceListPage,
  PlaceWithRelated,
} from '../../core/records/records';
import { action } from '../../ui/action/action';
import { Button } from '../../ui/button/button';
import { Loading } from '../../ui/loading/loading';
import { Page } from '../../ui/page/page';
import { ProblemAlert } from '../../ui/problem-alert/problem-alert';
import { FromPlacesList, PlaceDeleted, placesListParams } from './places-query';

/** How many places inside, and events, the page reads at a time. */
const SECTION_PAGE_SIZE = 50;

/** A place that lies directly in this one. */
interface InsideRow {
  readonly id: string;
  readonly name: string;
  readonly type: string;
}

/** An event at the place: when, what and who. */
interface EventRow {
  readonly id: string;
  /** The date as it's read; null when the event has none. */
  readonly date: string | null;
  readonly type: string;
  /** The people who took part; `id` is null for someone the user may not view. */
  readonly people: readonly { readonly id: string | null; readonly name: string }[];
}

/**
 * A place (`/places/:id`), read-only: its type, the places it lies in (links, the nearest first),
 * its coordinates, the places that lie directly in it (with "New place inside" for
 * `places: create`) and the events at the place itself, in date order (for `events: view`). Edit
 * leads to the form (`places: edit`); Delete (`places: delete`) runs the shared delete flow, which
 * also unlinks the places inside, and goes back to the list.
 */
@Component({
  selector: 'dulo-place-page',
  imports: [Button, Loading, Page, ProblemAlert, RouterLink, TranslocoPipe],
  templateUrl: './place.page.html',
  styleUrl: './place.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlacePage {
  private readonly base = inject(API_BASE_URL);
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);
  private readonly labels = inject(RecordLabels);
  private readonly deletion = inject(RecordDeletion);
  private readonly currentUser = inject(CurrentUser);
  private readonly router = inject(Router);

  protected readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id') ?? '')),
    { requireSync: true },
  );
  private readonly url = computed(() =>
    apiUrl(this.base, `/places/${encodeURIComponent(this.id())}`),
  );

  /** The list's query when the page was opened from it, so the link back returns to the same list. */
  protected readonly listParams = placesListParams(inject(Location).getState());
  /** Carried on to other places' pages and the form, so their way back still knows the list. */
  protected readonly linkState: FromPlacesList | undefined = this.listParams
    ? { placesList: this.listParams }
    : undefined;

  protected readonly place = httpResource<PlaceWithRelated>(() => this.url());
  /** The place as read; null until it has loaded (and while another place's page loads). */
  protected readonly current = computed(() => {
    const place = this.place.hasValue() ? this.place.value() : null;
    return place?.id === this.id() ? place : null;
  });
  protected readonly loading = computed(() => this.current() === null);
  protected readonly loadError = computed(() =>
    this.current() === null ? (this.place.error() ?? null) : null,
  );

  protected readonly name = computed(
    () => this.current()?.name ?? this.translate('placeholder.placeName'),
  );
  protected readonly type = computed(() => {
    this.locale.active();
    const place = this.current();
    return this.labels.placeType(place ?? { type: 'city' });
  });
  /** The places it lies in, the nearest first, each with its type ("municipality Габрово"). */
  protected readonly chain = computed(() => {
    const place = this.current();
    return place
      ? placeChain(place, place.related).map((larger) => ({
          id: larger.id,
          label: this.labels.placeWithType(larger),
        }))
      : [];
  });
  protected readonly coordinates = computed(() => {
    this.locale.active();
    const coordinates = this.current()?.coordinates;
    return coordinates ? this.labels.coordinates(coordinates) : null;
  });

  protected readonly editable = computed(() => this.currentUser.can('places', 'edit'));
  protected readonly deletable = computed(() => this.currentUser.can('places', 'delete'));
  protected readonly creatable = computed(() => this.currentUser.can('places', 'create'));
  protected readonly eventsShown = computed(() => this.currentUser.can('events', 'view'));

  protected readonly inside = pagedList<PlaceListPage>(() => ({
    url: apiUrl(this.base, '/places'),
    params: { enclosedBy: this.id(), limit: SECTION_PAGE_SIZE },
  }));
  protected readonly insideRows = computed<readonly InsideRow[]>(() => {
    this.locale.active();
    return this.inside
      .pages()
      .flatMap((page) => page.items)
      .map((place) => ({
        id: place.id,
        name: place.name,
        type: this.labels.placeType(place),
      }));
  });
  protected readonly insideLoading = computed(() => this.inside.loading());

  protected readonly events = pagedList<EventPage>(() =>
    this.eventsShown()
      ? {
          url: apiUrl(this.base, '/events'),
          params: { place: this.id(), sort: 'date', limit: SECTION_PAGE_SIZE },
        }
      : undefined,
  );
  protected readonly eventRows = computed<readonly EventRow[]>(() => {
    this.locale.active();
    return this.events.pages().flatMap((page) =>
      page.items.map((event) => ({
        id: event.id,
        date: event.date ? this.labels.date(event.date) : null,
        type: this.labels.eventType(event),
        // The family's partners first: they take part through it (a marriage at the place).
        people: [
          ...familyPartners(event, page.related),
          ...event.participants.map((p) => p.person),
        ].map((person) => {
          const summary = page.related.people[person];
          return summary
            ? { id: person, name: this.labels.person(summary) }
            : { id: null, name: this.translate('records.hiddenPerson') };
        }),
      })),
    );
  });
  protected readonly eventsLoading = computed(() => this.events.loading());

  /** Why the place couldn't be deleted; cleared when another place opens. */
  protected readonly deleteError = linkedSignal<string, unknown>({
    source: this.id,
    computation: () => null,
  });

  protected readonly remove = action(async () => {
    const place = this.current();
    if (!place) {
      return;
    }
    this.deleteError.set(null);
    try {
      const deleted = await this.deletion.delete({
        type: 'place',
        id: place.id,
        url: this.url(),
        version: place.version,
        label: place.name,
      });
      if (!deleted) {
        return;
      }
      const state: PlaceDeleted = {
        deletedPlace: {
          name: place.name,
          type: place.type,
          customType: place.customType,
          unlinked: deleted.unlinked,
        },
      };
      // The place's page is gone, so it leaves the history too.
      await this.router.navigate(['/places'], {
        queryParams: this.listParams,
        state,
        replaceUrl: true,
      });
    } catch (error: unknown) {
      this.deleteError.set(error);
    }
  });

  /** Reads the place again, e.g. after someone else changed it. */
  protected reload(): void {
    this.deleteError.set(null);
    this.place.reload();
    this.inside.reload();
    this.events.reload();
  }

  private translate(key: string): string {
    this.locale.active();
    return this.transloco.translate(key);
  }
}
