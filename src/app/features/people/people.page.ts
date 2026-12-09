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
import { PersonPage, RECORD_SEARCH_MAX_LENGTH, personLabel } from '../../core/records/records';
import { Button } from '../../ui/button/button';
import { SearchField, SelectField, SelectOption } from '../../ui/filters/filters';
import { Loading } from '../../ui/loading/loading';
import { Page } from '../../ui/page/page';
import { ProblemAlert } from '../../ui/problem-alert/problem-alert';
import {
  DEFAULT_ORDER,
  PEOPLE_ORDERS,
  PeopleQuery,
  deletedPerson,
  fromPeopleList,
  isOrdered,
  peopleQueryParams,
  peopleRequestParams,
  readPeopleQuery,
  samePeopleQuery,
} from './people-query';

/** A person as the list shows them; `placeholder` rows give the list its shape while it loads. */
interface PersonRow {
  readonly id: string;
  /** The name, already in the list's order, with the nickname after it; null without names. */
  readonly label: string | null;
  /** The sex, translated; empty when it isn't known. Other names are on the person's page. */
  readonly facts: readonly string[];
  readonly placeholder: boolean;
}

/**
 * People: everyone in the family tree, a page at a time. The address holds the search and the
 * order, and each change of it asks the server for the matching people. Sorted by surname, names
 * read surname first. Each name leads to the person's page; "New person" (`people: create`) to the
 * form. After a deletion, a line says who was deleted.
 */
@Component({
  selector: 'dulo-people-page',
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
  templateUrl: './people.page.html',
  styleUrl: './people.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PeoplePage {
  private readonly base = inject(API_BASE_URL);
  private readonly route = inject(ActivatedRoute);
  private readonly transloco = inject(TranslocoService);
  private readonly locale = inject(LocaleService);
  private readonly currentUser = inject(CurrentUser);

  protected readonly searchMaxLength = RECORD_SEARCH_MAX_LENGTH;

  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly query = computed(() => readPeopleQuery(this.params()), {
    equal: samePeopleQuery,
  });

  /** Who was just deleted, when the person's page came back here after deleting them. */
  protected readonly deleted = deletedPerson(inject(Location).getState());
  protected readonly creatable = computed(() => this.currentUser.can('people', 'create'));
  /** The list's query, carried along to a person's page for its link back. */
  protected readonly linkState = computed(() => fromPeopleList(this.params()));

  protected readonly list = pagedList<PersonPage>(() => ({
    url: apiUrl(this.base, '/people'),
    params: peopleRequestParams(this.query()),
  }));

  /** True while people for the address are on their way; the rows shown are older, or placeholders. */
  protected readonly loading = computed(() => this.list.loading());
  /** Why the people can't be shown, while nothing is on its way. */
  protected readonly loadError = computed(() => (this.loading() ? null : this.list.error()));

  protected readonly rows = computed<readonly PersonRow[]>(() => {
    this.locale.active();
    const pages = this.list.pages();
    if (pages.length === 0) {
      return this.loading() ? this.placeholderRows() : [];
    }
    const order = this.query().sort;
    return pages
      .flatMap((page) => page.items)
      .map((person) => {
        const label = personLabel(person, order);
        const nickname = person.names[0]?.nickname?.trim();
        return {
          id: person.id,
          label:
            label && nickname
              ? this.transloco.translate('people.withNickname', { name: label, nickname })
              : label,
          facts:
            person.sex === 'unknown' ? [] : [this.transloco.translate(`records.sex.${person.sex}`)],
          placeholder: false,
        };
      });
  });

  /** How many people match, on all pages; null before the first answer. */
  protected readonly total = computed(() => this.list.pages().at(-1)?.total ?? null);
  protected readonly shown = computed(() =>
    this.list.pages().reduce((count, page) => count + page.items.length, 0),
  );

  protected readonly filtered = computed(() => this.query().q !== '');
  protected readonly ordered = computed(() => isOrdered(this.query()));
  /** Whether anything differs from the defaults, so there is something to clear. */
  protected readonly anyFilterOn = computed(() => this.filtered() || this.ordered());

  /** "Given name, A to Z": each key in both directions. */
  protected readonly orderOptions = computed<readonly SelectOption[]>(() => {
    this.locale.active();
    return PEOPLE_ORDERS.map(({ sort, order }) => ({
      value: `${sort}:${order}`,
      label: this.transloco.translate('people.sort.option', { sort, order }),
    }));
  });
  protected readonly orderValue = computed(() => `${this.query().sort}:${this.query().order}`);

  /** Puts a change of the search or the order into the address. */
  private readonly changeQuery = queryChanger();
  /** The search field; its text goes into the address once typing stops. */
  protected readonly search = addressSearch(
    () => this.query().q,
    (q) => this.change({ q }, true),
  );

  protected orderBy(value: string): void {
    const chosen = PEOPLE_ORDERS.find(({ sort, order }) => `${sort}:${order}` === value);
    if (chosen) {
      this.change({ sort: chosen.sort, order: chosen.order });
    }
  }

  /** Drops the search and goes back to the default order. */
  protected clearFilters(): void {
    this.search.clear();
    this.change({ q: '', ...DEFAULT_ORDER });
  }

  private change(change: Partial<PeopleQuery>, replaceUrl = false): void {
    this.changeQuery(peopleQueryParams(change), replaceUrl);
  }

  private placeholderRows(): readonly PersonRow[] {
    const label = this.transloco.translate('placeholder.personName');
    const facts = [this.transloco.translate('placeholder.personFacts')];
    return [1, 2, 3].map((n) => ({ id: `placeholder-${n}`, label, facts, placeholder: true }));
  }
}
