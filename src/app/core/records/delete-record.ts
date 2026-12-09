import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ConfirmDialog } from '../../ui/dialog/confirm-dialog';
import { ifMatch } from '../api/if-match';
import { isProblem, toProblem } from '../api/problem';
import { RecordLabels, RecordLink, RecordType } from './record-labels';
import { Related } from './records';

/** The record to delete. */
export interface RecordToDelete {
  readonly type: RecordType;
  readonly id: string;
  /** Its address in the API, `/api/v1/people/{id}`. */
  readonly url: string;
  /** The version it was read at, for `If-Match`. */
  readonly version: number;
  /** How the dialogs name it. */
  readonly label: string;
}

/** A deletion that went through: how many records it unlinked the record from. */
export interface Deleted {
  readonly unlinked: number;
}

/**
 * Deletes a genealogy record, the same way for every type:
 *
 * 1. a `ConfirmDialog` asks first;
 * 2. `DELETE`, against the version the record was read at;
 * 3. when other records refer to it (409 `has-links`), a second dialog lists them, named from the
 *    problem's `related`, each with a link to its page in a new tab where it has one;
 * 4. once that is confirmed, `DELETE ?confirmed=true` removes those references with it.
 *
 * Answers null when the user kept the record; a failed request (412 included) rejects with the
 * error, for `<dulo-problem-alert>`. Where the page goes afterwards is up to it.
 */
@Injectable({ providedIn: 'root' })
export class RecordDeletion {
  private readonly http = inject(HttpClient);
  private readonly dialog = inject(ConfirmDialog);
  private readonly transloco = inject(TranslocoService);
  private readonly labels = inject(RecordLabels);

  async delete(record: RecordToDelete): Promise<Deleted | null> {
    const t = (key: string) =>
      this.transloco.translate(`records.delete.${key}`, {
        name: record.label,
        type: record.type,
      });
    const confirmed = await this.dialog.confirm({
      title: t('confirm.title'),
      message: t('confirm.message'),
      confirm: t('confirm.confirm'),
      cancel: t('confirm.cancel'),
      danger: true,
    });
    if (!confirmed) {
      return null;
    }
    try {
      await this.send(record, false);
      return { unlinked: 0 };
    } catch (error: unknown) {
      if (!isProblem(error, 'has-links')) {
        throw error;
      }
      const problem = toProblem(error);
      const links = (problem['links'] as RecordLink[] | undefined) ?? [];
      const related = problem['related'] as Related | undefined;
      const unlink = await this.dialog.confirm({
        title: t('links.title'),
        items: related
          ? links.map((link) => ({
              text: this.labels.link(link, record.id, related),
              href: this.labels.linkPage(link, related),
            }))
          : [],
        message: t('links.message'),
        confirm: t('links.confirm'),
        cancel: t('links.cancel'),
        danger: true,
      });
      if (!unlink) {
        return null;
      }
      await this.send(record, true);
      return { unlinked: links.length };
    }
  }

  private send(record: RecordToDelete, confirmed: boolean): Promise<unknown> {
    return firstValueFrom(
      this.http.delete(record.url, {
        headers: ifMatch(record.version),
        params: confirmed ? { confirmed: true } : {},
      }),
    );
  }
}
