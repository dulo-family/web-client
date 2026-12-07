import { Injectable, Signal, computed, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { LocaleService } from '../i18n/locale.service';
import {
  CHILD_RELATIONS,
  ChildRelation,
  DATE_MODIFIERS,
  DateModifier,
  EVENT_TYPES,
  EventType,
  NAME_TYPES,
  NameType,
  PARTICIPANT_ROLES,
  PLACE_TYPES,
  ParticipantRole,
  PlaceType,
  RELATIONSHIP_TYPES,
  RelationshipType,
  SEXES,
  Sex,
} from './records';

/** A choice of one of the records' values, with its label in the active language. */
export interface RecordOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

/**
 * The choices of the records' fields, translated (`records.<field>.<value>`), in the order forms
 * offer them. Each list is computed again when the language changes.
 */
@Injectable({ providedIn: 'root' })
export class RecordOptions {
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);

  readonly sexes = this.options<Sex>('sex', SEXES);
  readonly nameTypes = this.options<NameType>('nameType', NAME_TYPES);
  readonly relationshipTypes = this.options<RelationshipType>('relationship', RELATIONSHIP_TYPES);
  readonly childRelations = this.options<ChildRelation>('childRelation', CHILD_RELATIONS);
  readonly eventTypes = this.options<EventType>('eventType', EVENT_TYPES);
  readonly participantRoles = this.options<ParticipantRole>('participantRole', PARTICIPANT_ROLES);
  readonly placeTypes = this.options<PlaceType>('placeType', PLACE_TYPES);
  readonly dateModifiers = this.options<DateModifier>('dateModifier', DATE_MODIFIERS);

  private options<T extends string>(
    field: string,
    values: readonly T[],
  ): Signal<readonly RecordOption<T>[]> {
    return computed(() => {
      this.locale.active();
      return values.map((value) => ({
        value,
        label: this.transloco.translate(`records.${field}.${value}`),
      }));
    });
  }
}
