import { Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { LocaleService } from '../i18n/locale.service';
import { genealogicalDate } from './dates';
import { placeChain } from './places';
import {
  Coordinates,
  EventSummary,
  FamilySummary,
  GenealogicalDate,
  Person,
  PlaceSummary,
  PlaceType,
  Related,
  personLabel,
} from './records';

/** The record types of the API, as links and changes name them. */
export type RecordType = 'person' | 'family' | 'event' | 'place';

/** A reference from another record, as `has-links` and `restore-conflict` problems list them. */
export interface RecordLink {
  readonly entityType: string;
  readonly entityId: string;
  readonly field: string;
}

/**
 * Labels of records in the active language, for pages that name records from a `related` map:
 * people by their shown name, families by their partners ("Lucía Dubois & François Dubois"),
 * events by type and date ("Birth, about May 1890"), places by name. They read
 * `LocaleService.active()`, so a `computed` that calls them follows the language; call them in
 * `untracked` where that must not happen (a form's starting values).
 */
@Injectable({ providedIn: 'root' })
export class RecordLabels {
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);

  /** The person's shown name, or "Unnamed person". */
  person(person: Pick<Person, 'names'>): string {
    return personLabel(person) ?? this.t('records.unnamedPerson');
  }

  date(date: GenealogicalDate): string | null {
    return genealogicalDate(date, this.locale.active(), (key, params) => this.t(key, params));
  }

  /** The event's type ("Birth"); an event of the custom type goes by its own name. */
  eventType(event: Pick<EventSummary, 'type' | 'customType'>): string {
    return event.type === 'custom' && event.customType?.trim()
      ? event.customType.trim()
      : this.t(`records.eventType.${event.type}`);
  }

  /** "Birth, about May 1890"; an event of the custom type goes by its own name. */
  event(event: EventSummary): string {
    const type = this.eventType(event);
    const date = event.date ? this.date(event.date) : null;
    return date ? this.t('records.eventLabel', { type, date }) : type;
  }

  /** The partners, named from `related` ("A & B"), or "Family without partners". */
  family(family: Pick<FamilySummary, 'partners'>, related: Related): string {
    const partners = this.people(family.partners, related);
    return partners ?? this.t('records.familyWithoutPartners');
  }

  place(place: PlaceSummary): string {
    return place.name;
  }

  /** The type ("City"), or what kind of place an other place is, as typed ("Околия"). */
  placeType(place: { readonly type: PlaceType; readonly customType?: string | null }): string {
    const custom = place.type === 'other' ? place.customType?.trim() : null;
    return custom
      ? capitalize(custom, this.locale.active())
      : this.t(`records.placeType.${place.type}`);
  }

  /**
   * A place with its type before the name, as running text names it ("municipality Габрово"), so
   * places of the same name tell apart in a chain. The kind of an other place goes as typed; an
   * other place without one has its name only.
   */
  placeWithType(place: {
    readonly name: string;
    readonly type: PlaceType;
    readonly customType?: string | null;
  }): string {
    const custom = place.type === 'other' ? place.customType?.trim() : null;
    if (place.type === 'other' && !custom) {
      return place.name;
    }
    const type =
      custom || this.t(`records.placeType.${place.type}`).toLocaleLowerCase(this.locale.active());
    return this.t('records.placeWithType', { type, name: place.name });
  }

  /**
   * The places a place lies in, the nearest first, each with its type ("city Lyon, region
   * Auvergne-Rhône-Alpes, country France"), from `related`; null when it lies in none.
   */
  placeChain(place: { readonly enclosedBy?: string | null }, related: Related): string | null {
    const chain = placeChain(place, related);
    return chain.length > 0 ? chain.map((larger) => this.placeWithType(larger)).join(', ') : null;
  }

  /** What tells places of the same name apart: "City · region Auvergne-Rhône-Alpes, country France". */
  placeDetail(
    place: {
      readonly type: PlaceType;
      readonly customType?: string | null;
      readonly enclosedBy?: string | null;
    },
    related: Related,
  ): string {
    const type = this.placeType(place);
    const chain = this.placeChain(place, related);
    return chain ? this.t('records.placeDetail', { type, chain }) : type;
  }

  /** "45.764° N, 4.8357° E", with the numbers as the language writes them. */
  coordinates(coordinates: Coordinates): string {
    const number = new Intl.NumberFormat(this.locale.active(), { maximumFractionDigits: 6 });
    return this.t('records.coordinates', {
      latitude: number.format(Math.abs(coordinates.latitude)),
      north: coordinates.latitude < 0 ? 'no' : 'yes',
      longitude: number.format(Math.abs(coordinates.longitude)),
      east: coordinates.longitude < 0 ? 'no' : 'yes',
    });
  }

  /**
   * What a link means for the record it points at (`target`, of `targetType`), for the list of
   * what a deletion unlinks: "Partner in the family with François Dubois", "Child in the family of
   * Lucía Dubois & François Dubois", "Birth, about May 1890 (main person)". A record the user may
   * not view is named by its type only.
   */
  link(link: RecordLink, target: string, related: Related): string {
    const type = link.entityType.toLowerCase();
    const summary = this.summary(type, link.entityId, related);
    if (!summary) {
      return this.t('records.link.hidden', { type });
    }
    if (type === 'family' && (link.field === 'partners' || link.field === 'children')) {
      const family = summary as FamilySummary;
      if (link.field === 'partners') {
        const others = this.people(
          family.partners.filter((id) => id !== target),
          related,
        );
        return this.t('records.link.partner', {
          others: others ?? '',
          alone: others ? 'no' : 'yes',
        });
      }
      const parents = this.people(family.partners, related);
      return this.t('records.link.child', { parents: parents ?? '', none: parents ? 'no' : 'yes' });
    }
    if (type === 'event' && link.field === 'participants') {
      const event = summary as EventSummary;
      const role = event.participants.find((p) => p.person === target)?.role ?? 'other';
      return this.t('records.link.participant', { event: this.event(event), role });
    }
    if (type === 'place' && link.field === 'enclosedBy') {
      return this.t('records.link.enclosed', { place: this.place(summary as PlaceSummary) });
    }
    return this.label(type, summary, related);
  }

  /**
   * The app's page of the record a link comes from (`/people/{id}`), so the user can look at it
   * first; null when the user may not view it, or its type has no page yet (families come with
   * web-client#72).
   */
  linkPage(link: RecordLink, related: Related): string | null {
    const type = link.entityType.toLowerCase();
    if (!this.summary(type, link.entityId, related)) {
      return null;
    }
    const id = encodeURIComponent(link.entityId);
    switch (type) {
      case 'person':
        return `/people/${id}`;
      case 'place':
        return `/places/${id}`;
      case 'event':
        return `/events/${id}`;
      default:
        return null;
    }
  }

  /** Names the people (from `related`) joined with "&"; null without any. */
  private people(ids: readonly string[], related: Related): string | null {
    const names = ids.map((id) => {
      const person = related.people[id];
      return person ? this.person(person) : this.t('records.hiddenPerson');
    });
    return names.length > 0 ? names.join(' & ') : null;
  }

  private summary(type: string, id: string, related: Related): object | undefined {
    switch (type) {
      case 'person':
        return related.people[id];
      case 'family':
        return related.families[id];
      case 'event':
        return related.events[id];
      case 'place':
        return related.places[id];
      default:
        return undefined;
    }
  }

  private label(type: string, summary: object, related: Related): string {
    switch (type) {
      case 'person':
        return this.person(summary as Pick<Person, 'names'>);
      case 'family':
        return this.family(summary as FamilySummary, related);
      case 'event':
        return this.event(summary as EventSummary);
      default:
        return this.place(summary as PlaceSummary);
    }
  }

  /** Reads the language, so a `computed` that names records follows it. */
  private t(key: string, params?: Record<string, unknown>): string {
    this.locale.active();
    return this.transloco.translate(key, params);
  }
}

/** The text with its first letter upper case, as the language writes it ("околия" → "Околия"). */
export function capitalize(text: string, locale: string): string {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}
