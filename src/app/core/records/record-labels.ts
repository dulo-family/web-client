import { Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { LocaleService } from '../i18n/locale.service';
import { genealogicalDate } from './dates';
import {
  EventSummary,
  FamilySummary,
  GenealogicalDate,
  Person,
  PlaceSummary,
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
 * events by type and date ("Birth, about May 1890"), places by name. Read `LocaleService.active()`
 * in the `computed` that calls them, so they change with the language.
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

  /** "Birth, about May 1890"; an event of the custom type goes by its own name. */
  event(event: EventSummary): string {
    const type =
      event.type === 'custom' && event.customType?.trim()
        ? event.customType.trim()
        : this.t(`records.eventType.${event.type}`);
    const date = event.date ? this.date(event.date) : null;
    return date ? this.t('records.eventLabel', { type, date }) : type;
  }

  /** The partners, named from `related` ("A & B"), or "Family without partners". */
  family(family: FamilySummary, related: Related): string {
    const partners = this.people(family.partners, related);
    return partners ?? this.t('records.familyWithoutPartners');
  }

  place(place: PlaceSummary): string {
    return place.name;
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
    return this.label(type, summary, related);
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

  private t(key: string, params?: Record<string, unknown>): string {
    return this.transloco.translate(key, params);
  }
}
