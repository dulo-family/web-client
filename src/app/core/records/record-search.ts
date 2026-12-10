import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { PickerOption, PickerResults } from '../../ui/record-picker/record-picker';
import { API_BASE_URL, apiUrl } from '../api/api';
import { LocaleService } from '../i18n/locale.service';
import { RecordLabels } from './record-labels';
import { FamilyPage, PersonPage, PlacePage } from './records';

/** How many records a picker lists at a time. */
export const PICKER_SIZE = 10;

/** A family as the picker shows it, with its partners, who take part in its events through it. */
export interface FamilyOption extends PickerOption {
  readonly partners: readonly string[];
  /** The partners' names, as the family's label has them. */
  readonly partnerNames: string;
}

/**
 * The searches behind `<dulo-record-picker>`: people (by name, with the sex as the detail), places
 * (by name, with the type and where they lie) and families (by a partner's name, with the
 * relationship), the first `PICKER_SIZE` of each, A to Z.
 */
@Injectable({ providedIn: 'root' })
export class RecordSearch {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly labels = inject(RecordLabels);
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);

  /**
   * People whose names match; `disabled` says why someone can't be chosen (null when they can).
   */
  async people(
    text: string,
    disabled: (id: string) => string | null = () => null,
  ): Promise<PickerResults> {
    const page = await firstValueFrom(
      this.http.get<PersonPage>(apiUrl(this.base, '/people'), { params: this.params(text) }),
    );
    this.locale.active();
    return {
      options: page.items.map((person) => ({
        id: person.id,
        label: this.labels.person(person),
        detail:
          person.sex === 'unknown' ? '' : this.transloco.translate(`records.sex.${person.sex}`),
        disabled: disabled(person.id),
      })),
      more: Boolean(page.next),
    };
  }

  async places(text: string): Promise<PickerResults> {
    const page = await firstValueFrom(
      this.http.get<PlacePage>(apiUrl(this.base, '/places'), { params: this.params(text) }),
    );
    return {
      options: page.items.map((place) => ({
        id: place.id,
        label: place.name,
        detail: this.labels.placeDetail(place, page.related),
      })),
      more: Boolean(page.next),
    };
  }

  /** Families whose partners' names match. */
  async families(text: string): Promise<{ options: readonly FamilyOption[]; more: boolean }> {
    const page = await firstValueFrom(
      this.http.get<FamilyPage>(apiUrl(this.base, '/families'), { params: this.params(text) }),
    );
    this.locale.active();
    return {
      options: page.items.map((family) => {
        const label = this.labels.family(family, page.related);
        return {
          id: family.id,
          label,
          detail: this.transloco.translate(`records.relationship.${family.relationshipType}`),
          partners: family.partners,
          partnerNames: label,
        };
      }),
      more: Boolean(page.next),
    };
  }

  private params(text: string): Record<string, string | number> {
    return text ? { q: text, limit: PICKER_SIZE } : { limit: PICKER_SIZE };
  }
}
