import { Location } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { map } from 'rxjs';
import { API_BASE_URL, apiUrl } from '../../core/api/api';
import { CurrentUser } from '../../core/auth/current-user';
import { LocaleService } from '../../core/i18n/locale.service';
import { familyPartners } from '../../core/records/events';
import { placeChain } from '../../core/records/places';
import { RecordDeletion } from '../../core/records/delete-record';
import { RecordLabels } from '../../core/records/record-labels';
import { EventWithRelated } from '../../core/records/records';
import { action } from '../../ui/action/action';
import { Button } from '../../ui/button/button';
import { Loading } from '../../ui/loading/loading';
import { Page } from '../../ui/page/page';
import { ProblemAlert } from '../../ui/problem-alert/problem-alert';
import { EventDeleted, FromEventsList, eventsListParams } from './events-query';

/** Someone in the event: a link to their page, unless the user may not view them. */
interface PersonRow {
  readonly id: string | null;
  readonly name: string;
  readonly role: string;
}

/**
 * An event (`/events/:id`), read-only: the type as the title and the date under it; the date with
 * the source's own words, the place with the places it lies in and the family; the people (the
 * family's partners, who take part through it, then everyone named with their role); the
 * description. Edit leads to the form (`events: edit`); Delete (`events: delete`) asks, deletes
 * and goes back to the list (nothing links to an event, so there is nothing to unlink).
 */
@Component({
  selector: 'dulo-event-page',
  imports: [Button, Loading, Page, ProblemAlert, RouterLink, TranslocoPipe],
  templateUrl: './event.page.html',
  styleUrl: './event.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventPage {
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
    apiUrl(this.base, `/events/${encodeURIComponent(this.id())}`),
  );

  /** The list's query when the page was opened from it, so the link back returns to the same list. */
  protected readonly listParams = eventsListParams(inject(Location).getState());
  protected readonly linkState: FromEventsList | undefined = this.listParams
    ? { eventsList: this.listParams }
    : undefined;

  protected readonly event = httpResource<EventWithRelated>(() => this.url());
  /** The event as read; null until it has loaded (and while another event's page loads). */
  protected readonly current = computed(() => {
    const event = this.event.hasValue() ? this.event.value() : null;
    return event?.id === this.id() ? event : null;
  });
  protected readonly loading = computed(() => this.current() === null);
  protected readonly loadError = computed(() =>
    this.current() === null ? (this.event.error() ?? null) : null,
  );

  protected readonly type = computed(() => {
    const event = this.current();
    return event ? this.labels.eventType(event) : this.translate('placeholder.eventType');
  });
  /** The date as it's read; null for an event without one. */
  protected readonly date = computed(() => {
    const date = this.current()?.date;
    return date ? this.labels.date(date) : null;
  });
  /** The source's own words, beside a date that has a start. */
  protected readonly sourceWords = computed(() => {
    const date = this.current()?.date;
    return date?.start && date.text?.trim() ? date.text.trim() : null;
  });
  protected readonly place = computed(() => {
    const event = this.current();
    const place = event?.place ? event.related.places[event.place] : undefined;
    if (!event || !place) {
      return null;
    }
    const chain = placeChain(place, event.related);
    return {
      id: place.id,
      name: place.name,
      chain: chain.map((larger) => larger.name).join(', '),
    };
  });
  /** Whether the event is at a place the user may not view. */
  protected readonly hiddenPlace = computed(() => {
    const event = this.current();
    return Boolean(event?.place && !event.related.places[event.place]);
  });
  protected readonly family = computed(() => {
    const event = this.current();
    if (!event?.family) {
      return null;
    }
    const family = event.related.families[event.family];
    return family
      ? this.labels.family(family, event.related)
      : this.translate('event.hiddenFamily');
  });
  protected readonly people = computed<readonly PersonRow[]>(() => {
    this.locale.active();
    const event = this.current();
    if (!event) {
      return [];
    }
    const row = (id: string, role: string): PersonRow => {
      const person = event.related.people[id];
      return person
        ? { id, name: this.labels.person(person), role }
        : { id: null, name: this.translate('records.hiddenPerson'), role };
    };
    const partner = this.translate('event.throughFamily');
    return [
      ...familyPartners(event, event.related).map((id) => row(id, partner)),
      ...event.participants.map((p) =>
        row(p.person, this.translate(`records.participantRole.${p.role}`)),
      ),
    ];
  });
  protected readonly description = computed(() => this.current()?.description?.trim() || null);

  protected readonly editable = computed(() => this.currentUser.can('events', 'edit'));
  protected readonly deletable = computed(() => this.currentUser.can('events', 'delete'));
  protected readonly placesShown = computed(() => this.currentUser.can('places', 'view'));
  protected readonly peopleShown = computed(() => this.currentUser.can('people', 'view'));
  protected readonly readOnly = computed(() => !this.editable() && !this.deletable());

  /** Why the event couldn't be deleted; cleared when another event opens. */
  protected readonly deleteError = linkedSignal<string, unknown>({
    source: this.id,
    computation: () => null,
  });

  protected readonly remove = action(async () => {
    const event = this.current();
    if (!event) {
      return;
    }
    this.deleteError.set(null);
    const label = this.labels.event({ ...event, deleted: false });
    try {
      const deleted = await this.deletion.delete({
        type: 'event',
        id: event.id,
        url: this.url(),
        version: event.version,
        label,
      });
      if (!deleted) {
        return;
      }
      const state: EventDeleted = { deletedEvent: { label } };
      // The event's page is gone, so it leaves the history too.
      await this.router.navigate(['/events'], {
        queryParams: this.listParams,
        state,
        replaceUrl: true,
      });
    } catch (error: unknown) {
      this.deleteError.set(error);
    }
  });

  /** Reads the event again, e.g. after someone else changed it. */
  protected reload(): void {
    this.deleteError.set(null);
    this.event.reload();
  }

  private translate(key: string): string {
    this.locale.active();
    return this.transloco.translate(key);
  }
}
