import { Location } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom, map } from 'rxjs';
import { API_BASE_URL, apiUrl } from '../../core/api/api';
import { ifMatch } from '../../core/api/if-match';
import { LocaleService } from '../../core/i18n/locale.service';
import { RecordLabels, capitalize } from '../../core/records/record-labels';
import { RecordOptions } from '../../core/records/record-options';
import { enclosingTypes, liesIn } from '../../core/records/places';
import {
  PLACE_CUSTOM_TYPE_MAX_LENGTH,
  PLACE_NAME_MAX_LENGTH,
  PlacePage as PlaceListPage,
  PlaceSummary,
  PlaceType,
  PlaceWithRelated,
  Related,
} from '../../core/records/records';
import { UnsavedChanges } from '../../core/unsaved/unsaved-changes';
import { action } from '../../ui/action/action';
import { Button } from '../../ui/button/button';
import { InputField, SelectField } from '../../ui/filters/filters';
import { FormActions } from '../../ui/form-actions/form-actions';
import { Loading } from '../../ui/loading/loading';
import { Page } from '../../ui/page/page';
import { ProblemAlert } from '../../ui/problem-alert/problem-alert';
import { PickerOption, PickerSearch, RecordPicker } from '../../ui/record-picker/record-picker';
import {
  EnclosingPlace,
  PlaceDraft,
  blankDraft,
  coordinatePair,
  draftOf,
  draftValid,
  misfit,
  placeProblems,
  placeRequest,
  sameDraft,
} from './place-form';
import { FromPlacesList, placesListParams } from './places-query';

/** How many places the "Lies in" picker lists at a time. */
export const PLACE_PICKER_SIZE = 10;

/**
 * A place's form: `/places/new` (`places: create`) creates one with `POST /places`, and with
 * `?in={id}` ("New place inside") starts lying in that place; `/places/:id/edit` (`places: edit`)
 * saves one with `PUT /places/{id}` against the version it was read at. The type has no default.
 * "Lies in" picks the larger place from the types above the place's own (`GET /places?type=`), and
 * says when the chosen one no longer fits the type. Coordinates are both or neither; pasting both
 * into one field fills both. Leaving with unsaved changes asks first; a save goes to the place.
 */
@Component({
  selector: 'dulo-place-form-page',
  imports: [
    Button,
    FormActions,
    InputField,
    Loading,
    Page,
    ProblemAlert,
    RecordPicker,
    RouterLink,
    SelectField,
    TranslocoPipe,
  ],
  templateUrl: './place-form.page.html',
  styleUrl: './place-form.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlaceFormPage {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);
  private readonly labels = inject(RecordLabels);
  private readonly options = inject(RecordOptions);
  private readonly router = inject(Router);

  protected readonly nameMaxLength = PLACE_NAME_MAX_LENGTH;
  protected readonly customTypeMaxLength = PLACE_CUSTOM_TYPE_MAX_LENGTH;

  private readonly route = inject(ActivatedRoute);
  /** The place's id; null for a new place. */
  protected readonly id = toSignal(this.route.paramMap.pipe(map((params) => params.get('id'))), {
    requireSync: true,
  });
  /** For a new place inside another ("New place inside"): that place's id. */
  protected readonly parentId = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('in'))),
    { requireSync: true },
  );
  private readonly url = computed(() => {
    const id = this.id();
    return apiUrl(this.base, id ? `/places/${encodeURIComponent(id)}` : '/places');
  });

  /** The list's query, carried from the list (through the place's page), for the way back. */
  protected readonly listParams = placesListParams(inject(Location).getState());
  protected readonly linkState: FromPlacesList | undefined = this.listParams
    ? { placesList: this.listParams }
    : undefined;

  protected readonly place = httpResource<PlaceWithRelated>(() =>
    this.id() ? this.url() : undefined,
  );
  private readonly parent = httpResource<PlaceWithRelated>(() => {
    const parentId = this.parentId();
    return !this.id() && parentId
      ? apiUrl(this.base, `/places/${encodeURIComponent(parentId)}`)
      : undefined;
  });
  /** The place as last read; null for a new place, and until it has loaded. */
  protected readonly current = computed(() =>
    this.place.hasValue() ? (this.place.value() ?? null) : null,
  );
  /** The place a new place starts lying in; null without one, and until it has loaded. */
  protected readonly parentPlace = computed(() =>
    this.parent.hasValue() ? (this.parent.value() ?? null) : null,
  );
  protected readonly loading = computed(() =>
    this.id() !== null ? this.current() === null : this.parentId() !== null && !this.parentPlace(),
  );
  protected readonly loadError = computed(() => {
    if (this.id() !== null) {
      return this.current() === null ? (this.place.error() ?? null) : null;
    }
    return this.parentPlace() === null ? (this.parent.error() ?? null) : null;
  });

  /**
   * The form as it started: the place as read, or a blank one (lying in the parent, if any). It
   * doesn't follow the language: a change of it would start the form over.
   */
  private readonly saved = computed<PlaceDraft>(() => {
    const place = this.current();
    const parent = this.parentPlace();
    return untracked(() => {
      if (place) {
        const larger = place.enclosedBy ? place.related.places[place.enclosedBy] : undefined;
        return draftOf(place, larger ? this.option(larger, place.related) : null);
      }
      return blankDraft(parent ? this.option(parent, parent.related) : null);
    });
  });
  // The form's values start from the place, and start over whenever it is read again.
  protected readonly name = linkedSignal(() => this.saved().name);
  protected readonly type = linkedSignal<PlaceType | ''>(() => this.saved().type);
  protected readonly customType = linkedSignal(() => this.saved().customType);
  protected readonly enclosedBy = linkedSignal<EnclosingPlace | null>(
    () => this.saved().enclosedBy,
  );
  protected readonly latitude = linkedSignal(() => this.saved().latitude);
  protected readonly longitude = linkedSignal(() => this.saved().longitude);
  private readonly draft = computed<PlaceDraft>(() => ({
    name: this.name(),
    type: this.type(),
    customType: this.customType(),
    enclosedBy: this.enclosedBy(),
    latitude: this.latitude(),
    longitude: this.longitude(),
  }));

  protected readonly title = computed(() => {
    this.locale.active();
    if (this.id() === null) {
      return this.transloco.translate('place.new');
    }
    return this.current()?.name ?? this.transloco.translate('placeholder.placeName');
  });
  /** Where Back and Cancel lead: the place, the place it was to lie in, or the list. */
  protected readonly back = computed(() => {
    this.locale.active();
    const id = this.id() ?? this.parentId();
    if (!id) {
      return { link: ['/places'], label: this.transloco.translate('place.back') };
    }
    const name = this.id() ? this.current()?.name : this.parentPlace()?.name;
    return {
      link: ['/places', id],
      label: name ?? this.transloco.translate('placeholder.placeName'),
    };
  });
  protected readonly types = computed(() => this.options.placeTypes());

  private readonly attempted = signal(false);
  /** Set once saved, so leaving for the place's page doesn't ask. */
  private readonly done = signal(false);
  protected readonly changed = computed(
    () => !this.done() && !this.loading() && !sameDraft(this.draft(), this.saved()),
  );
  protected readonly saveError = signal<unknown>(null);

  /** What is wrong, once a save was tried; a place that doesn't fit the type, at once. */
  protected readonly problems = computed(() => {
    const problems = placeProblems(this.draft());
    const shown = this.attempted();
    return {
      name: shown && problems.name,
      type: shown && problems.type,
      coordinates: shown ? problems.coordinates : null,
    };
  });
  protected readonly enclosedByError = computed(() => {
    this.locale.active();
    const draft = this.draft();
    if (!misfit(draft) || !draft.type || !draft.enclosedBy) {
      return null;
    }
    return this.transloco.translate('place.form.misfit', {
      type: capitalize(this.plural(draft.type), this.locale.active()),
      larger: this.plural(draft.enclosedBy.type),
    });
  });
  /**
   * Under "Lies in": the chosen place's detail, or which places the list offers for the type
   * ("Lists only larger places: counties, regions, countries and other places").
   */
  protected readonly enclosedByHint = computed(() => {
    this.locale.active();
    const chosen = this.enclosedBy();
    if (chosen && !this.enclosedByError()) {
      return this.labels.placeDetail(chosen, chosen.related);
    }
    const type = this.type();
    if (!type) {
      return this.transloco.translate('place.form.inHint.noType');
    }
    const larger = enclosingTypes(type);
    if (!larger) {
      return this.transloco.translate('place.form.inHint.any');
    }
    const levels = larger.filter((larger) => larger !== 'other').reverse();
    if (levels.length === 0) {
      return this.transloco.translate('place.form.inHint.largest');
    }
    const types = new Intl.ListFormat(this.locale.active(), { type: 'conjunction' }).format([
      ...levels.map((level) => this.plural(level)),
      this.plural('other'),
    ]);
    return this.transloco.translate('place.form.inHint.larger', { types });
  });

  private readonly latitudeField = viewChild<InputField>('latitudeField');
  private readonly longitudeField = viewChild<InputField>('longitudeField');

  constructor() {
    inject(UnsavedChanges).track(this.changed);
  }

  /**
   * The places the picker offers: those whose type the place may lie in, without the place itself;
   * the places inside it are greyed, since it can't lie in them.
   */
  protected readonly searchPlaces: PickerSearch = async (text) => {
    const self = this.current();
    const types = enclosingTypes(this.type() || null);
    const params: Record<string, string | number | readonly string[]> = {
      limit: PLACE_PICKER_SIZE,
    };
    if (text) {
      params['q'] = text;
    }
    if (types) {
      params['type'] = types;
    }
    const page = await firstValueFrom(
      this.http.get<PlaceListPage>(apiUrl(this.base, '/places'), { params }),
    );
    const options = page.items
      .filter((place) => place.id !== self?.id)
      .map((place) => {
        const option = this.option(place, page.related);
        return self && liesIn(place, self.id, page.related)
          ? {
              ...option,
              disabled: this.transloco.translate('place.form.insideSelf', { name: self.name }),
            }
          : option;
      });
    return { options, more: Boolean(page.next) };
  };

  protected setType(type: string): void {
    this.type.set(type as PlaceType);
  }

  protected setEnclosedBy(option: PickerOption | null): void {
    this.enclosedBy.set(option as EnclosingPlace | null);
  }

  /** A coordinate as typed; a pair pasted into either field fills both. */
  protected setCoordinate(field: 'latitude' | 'longitude', text: string): void {
    const pair = coordinatePair(text);
    if (!pair) {
      this[field].set(text);
      return;
    }
    this.latitude.set(pair.latitude);
    this.longitude.set(pair.longitude);
    // The field shows what was pasted until told otherwise, also when its value stays the same.
    this.latitudeField()?.value.set(pair.latitude);
    this.longitudeField()?.value.set(pair.longitude);
  }

  protected readonly save = action(async () => {
    this.attempted.set(true);
    if (this.loading() || !draftValid(this.draft())) {
      return;
    }
    const place = this.current();
    if (place && !this.changed()) {
      await this.leave(place.id);
      return;
    }
    this.saveError.set(null);
    const request = placeRequest(this.draft());
    let saved: PlaceWithRelated;
    try {
      saved = await firstValueFrom(
        place
          ? this.http.put<PlaceWithRelated>(this.url(), request, {
              headers: ifMatch(place.version),
            })
          : this.http.post<PlaceWithRelated>(this.url(), request),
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

  /** Reads the place again, e.g. after someone else changed it: the form starts over. */
  protected reload(): void {
    this.saveError.set(null);
    this.attempted.set(false);
    this.place.reload();
    this.parent.reload();
  }

  /** A place as the picker shows it. */
  private option(
    place: Pick<PlaceSummary, 'id' | 'name' | 'type' | 'enclosedBy'>,
    related: Related,
  ): EnclosingPlace {
    return {
      id: place.id,
      label: place.name,
      detail: this.labels.placeDetail(place, related),
      type: place.type,
      enclosedBy: place.enclosedBy,
      related,
    };
  }

  /** "cities", "other places". */
  private plural(type: PlaceType): string {
    return this.transloco.translate(`records.placeTypePlural.${type}`);
  }

  /** To the place's page, in place of the form in the history. */
  private async leave(id: string): Promise<void> {
    await this.router.navigate(['/places', id], { state: this.linkState, replaceUrl: true });
  }
}
