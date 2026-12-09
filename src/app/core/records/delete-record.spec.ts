import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { settle } from '../../../testing/http';
import { provideI18nTesting } from '../../../testing/i18n';
import { FRANCOIS, LUCIA, noRelated } from '../../../testing/people';
import { ConfirmDialog } from '../../ui/dialog/confirm-dialog';
import { Deleted, RecordDeletion, RecordToDelete } from './delete-record';

const URL = 'http://api.test/api/v1/people/p-lucia';
const LUCIA_RECORD: RecordToDelete = {
  type: 'person',
  id: LUCIA.id,
  url: URL,
  version: 4,
  label: 'Lucía Hernández García',
};

/** The 409 the server answers while other records refer to Lucía. */
const HAS_LINKS = {
  type: 'urn:dulo:problem:has-links',
  status: 409,
  title: 'Has links',
  links: [
    { entityType: 'family', entityId: 'f1', field: 'partners' },
    { entityType: 'event', entityId: 'e1', field: 'participants' },
  ],
  related: {
    ...noRelated(),
    people: {
      [FRANCOIS.id]: { id: FRANCOIS.id, names: FRANCOIS.names, sex: 'male', deleted: false },
    },
    families: {
      f1: {
        id: 'f1',
        partners: [FRANCOIS.id, LUCIA.id],
        relationshipType: 'married',
        deleted: false,
      },
    },
    events: {
      e1: {
        id: 'e1',
        type: 'marriage',
        date: { modifier: 'exact', start: { year: 1912, month: 6, day: 12 } },
        participants: [{ person: LUCIA.id, role: 'principal' }],
        deleted: false,
      },
    },
  },
};

describe('RecordDeletion', () => {
  let http: HttpTestingController;
  let confirm: ReturnType<typeof vi.fn>;
  let deletion: RecordDeletion;

  beforeEach(() => {
    confirm = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18nTesting(),
        { provide: ConfirmDialog, useValue: { confirm } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    deletion = TestBed.inject(RecordDeletion);
  });

  afterEach(() => http.verify());

  const deleteRequest =
    (confirmed: boolean) =>
    (request: HttpRequest<unknown>): boolean =>
      request.method === 'DELETE' &&
      request.url === URL &&
      request.headers.get('If-Match') === '"4"' &&
      request.params.get('confirmed') === (confirmed ? 'true' : null);

  it('asks first, and deletes nothing when the record is kept', async () => {
    confirm.mockResolvedValue(false);

    await expect(deletion.delete(LUCIA_RECORD)).resolves.toBeNull();

    expect(confirm).toHaveBeenCalledWith({
      title: 'Delete Lucía Hernández García?',
      message: 'The person can be restored later from their history.',
      confirm: 'Delete',
      cancel: 'Keep',
      danger: true,
    });
    http.expectNone(() => true);
  });

  it('deletes a record nothing links to at once', async () => {
    confirm.mockResolvedValue(true);

    const deleted = deletion.delete(LUCIA_RECORD);
    await settle();
    http.expectOne(deleteRequest(false)).flush(null, { status: 204, statusText: 'No Content' });

    await expect(deleted).resolves.toEqual<Deleted>({ unlinked: 0 });
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('lists the links and deletes with them once that is confirmed', async () => {
    confirm.mockResolvedValue(true);

    const deleted = deletion.delete(LUCIA_RECORD);
    await settle();
    http.expectOne(deleteRequest(false)).flush(HAS_LINKS, { status: 409, statusText: 'Conflict' });
    await settle();
    http.expectOne(deleteRequest(true)).flush(null, { status: 204, statusText: 'No Content' });

    await expect(deleted).resolves.toEqual<Deleted>({ unlinked: 2 });
    expect(confirm).toHaveBeenLastCalledWith({
      title: 'Lucía Hernández García is linked to other records',
      items: [
        'Partner in the family with François Dubois',
        'Marriage, June 12, 1912 (main person)',
      ],
      message: 'Deleting removes the person from these records. The records themselves stay.',
      confirm: 'Unlink and delete',
      cancel: 'Keep',
      danger: true,
    });
  });

  it('keeps the record when the links are not confirmed', async () => {
    confirm.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    const deleted = deletion.delete(LUCIA_RECORD);
    await settle();
    http.expectOne(deleteRequest(false)).flush(HAS_LINKS, { status: 409, statusText: 'Conflict' });

    await expect(deleted).resolves.toBeNull();
  });

  it('fails with any other error, such as a change in the meantime', async () => {
    confirm.mockResolvedValue(true);

    const deleted = deletion.delete(LUCIA_RECORD);
    await settle();
    http
      .expectOne(deleteRequest(false))
      .flush(
        { type: 'urn:dulo:problem:concurrent-modification', status: 412 },
        { status: 412, statusText: 'Precondition Failed' },
      );

    await expect(deleted).rejects.toMatchObject({ status: 412 });
  });
});
