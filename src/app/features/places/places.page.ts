import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Location } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { API_BASE_URL, apiUrl } from '../../core/api/api';
import { addressSearch, queryChanger } from '../../core/api/list-address';
import { pagedList } from '../../core/api/paged-list';
import { CurrentUser } from '../../core/auth/current-user';
import { LocaleService } from '../../core/i18n/locale.service';
import { RecordLabels } from '../../core/records/record-labels';
import { PlacePage, RECORD_SEARCH_MAX_LENGTH } from '../../core/records/records';
import { Button } from '../../ui/button/button';
import { SearchField, SelectField, SelectOption } from '../../ui/filters/filters';
import { Loading } from '../../ui/loading/loading';
import { Page } from '../../ui/page/page';
import { ProblemAlert } from '../../ui/problem-alert/problem-alert';
import {
  DEFAULT_ORDER,
  PLACE_ORDERS,
  PlacesQuery,
  deletedPlace,
  fromPlacesList,
  placesQueryParams,
  placesRequestParams,
  readPlacesQuery,
  samePlacesQuery,
} from './places-query';

/** A place as the list shows it; `placeholder` rows give the list its shape while it loads. */
interface PlaceRow {
  readonly id: string;
  readonly name: string;
  /** The type, and the places it lies in ("in Auvergne-Rhône-Alpes, France"). */
  readonly facts: readonly string[];
  readonly placeholder: boolean;
}

/**
 * Places: every place in the family tree, by name, a page at a time. The address holds the search
 * and the order. Each row has the type and the places it lies in; each name leads to the place's
 * page, "New place" (`places: create`) to the form. After a deletion, a line says which place.
 */
@Component({
  selector: 'dulo-places-page',
  imports: [
    Button,
    Loading,
    Page,
    ProblemAlert,
    RouterLink,
    SearchField,
    SelectField,
    TranslocoPipe,
  ],
  templateUrl: './places.page.html',
  styleUrl: './places.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlacesPage {
  private readonly base = inject(API_BASE_URL);
  private readonly route = inject(ActivatedRoute);
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);
  private readonly labels = inject(RecordLabels);
  private readonly currentUser = inject(CurrentUser);

  protected readonly searchMaxLength = RECORD_SEARCH_MAX_LENGTH;

  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly query = computed(() => readPlacesQuery(this.params()), {
    equal: samePlacesQuery,
  });

  /** Which place was just deleted, when its page came back here after deleting it. */
  private readonly deletedPlace = deletedPlace(inject(Location).getState());
  /** What the line says about it: its name, its type ("City") and the type's key, for grammar. */
  protected readonly deleted = computed(() => {
    this.locale.active();
    const deleted = this.deletedPlace;
    return deleted
      ? {
          name: deleted.name,
          unlinked: deleted.unlinked,
          type: this.labels.placeType(deleted),
          // For grammar: Bulgarian words agree with the type, and a custom one has no known gender.
          kind: deleted.type === 'other' && deleted.customType ? 'custom' : deleted.type,
        }
      : null;
  });
  protected readonly creatable = computed(() => this.currentUser.can('places', 'create'));
  /** The list's query, carried along to a place's page for its link back. */
  protected readonly linkState = computed(() => fromPlacesList(this.params()));

  protected readonly list = pagedList<PlacePage>(() => ({
    url: apiUrl(this.base, '/places'),
    params: placesRequestParams(this.query()),
  }));

  /** True while places for the address are on their way; the rows shown are older, or placeholders. */
  protected readonly loading = computed(() => this.list.loading());
  /** Why the places can't be shown, while nothing is on its way. */
  protected readonly loadError = computed(() => (this.loading() ? null : this.list.error()));

  protected readonly rows = computed<readonly PlaceRow[]>(() => {
    this.locale.active();
    const pages = this.list.pages();
    if (pages.length === 0) {
      return this.loading() ? this.placeholderRows() : [];
    }
    return pages.flatMap((page) =>
      page.items.map((place) => {
        const chain = this.labels.placeChain(place, page.related);
        return {
          id: place.id,
          name: place.name,
          facts: [
            this.labels.placeType(place),
            ...(chain ? [this.transloco.translate('places.in', { chain })] : []),
          ],
          placeholder: false,
        };
      }),
    );
  });

  /** How many places match, on all pages; null before the first answer. */
  protected readonly total = computed(() => this.list.pages().at(-1)?.total ?? null);
  protected readonly shown = computed(() =>
    this.list.pages().reduce((count, page) => count + page.items.length, 0),
  );

  protected readonly filtered = computed(() => this.query().q !== '');
  protected readonly ordered = computed(() => this.query().order !== DEFAULT_ORDER);
  /** Whether anything differs from the defaults, so there is something to clear. */
  protected readonly anyFilterOn = computed(() => this.filtered() || this.ordered());

  protected readonly orderOptions = computed<readonly SelectOption[]>(() => {
    this.locale.active();
    return PLACE_ORDERS.map((order) => ({
      value: order,
      label: this.transloco.translate('places.order.option', { order }),
    }));
  });

  /** Puts a change of the search or the order into the address. */
  private readonly changeQuery = queryChanger();
  /** The search field; its text goes into the address once typing stops. */
  protected readonly search = addressSearch(
    () => this.query().q,
    (q) => this.change({ q }, true),
  );

  protected orderBy(value: string): void {
    const order = PLACE_ORDERS.find((known) => known === value);
    if (order) {
      this.change({ order });
    }
  }

  /** Drops the search and goes back to the default order. */
  protected clearFilters(): void {
    this.search.clear();
    this.change({ q: '', order: DEFAULT_ORDER });
  }

  private change(change: Partial<PlacesQuery>, replaceUrl = false): void {
    this.changeQuery(placesQueryParams(change), replaceUrl);
  }

  private placeholderRows(): readonly PlaceRow[] {
    const name = this.transloco.translate('placeholder.placeName');
    const facts = [this.transloco.translate('placeholder.placeFacts')];
    return [1, 2, 3].map((n) => ({ id: `placeholder-${n}`, name, facts, placeholder: true }));
  }
}
