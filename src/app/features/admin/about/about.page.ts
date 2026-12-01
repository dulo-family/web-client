import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { API_BASE_URL, ServerInfo, apiUrl } from '../../../core/api/api';
import { CLIENT_VERSION, isRelease } from '../../../core/version';
import { Button } from '../../../ui/button/button';
import { Loading } from '../../../ui/loading/loading';
import { Page } from '../../../ui/page/page';
import { ProblemAlert } from '../../../ui/problem-alert/problem-alert';

export const CLIENT_REPOSITORY = 'https://github.com/dulo-family/web-client';
export const SERVER_REPOSITORY = 'https://github.com/dulo-family/dulo-server';
export const LICENSE_URL = 'https://www.gnu.org/licenses/agpl-3.0.html';

/** The source of a version: its release tag, or the repository for other builds. */
function sourceUrl(repository: string, version: string | null): string {
  return version && isRelease(version) ? `${repository}/tree/v${version}` : repository;
}

/**
 * Administration → About: which web client and server are running (the server's from
 * `GET /server`), with links to the source of each and to the license.
 */
@Component({
  selector: 'dulo-about-page',
  imports: [Button, Loading, Page, ProblemAlert, TranslocoPipe],
  templateUrl: './about.page.html',
  styleUrl: './about.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AboutPage {
  private readonly base = inject(API_BASE_URL);

  protected readonly clientVersion = inject(CLIENT_VERSION);
  protected readonly clientSource = sourceUrl(CLIENT_REPOSITORY, this.clientVersion);
  protected readonly licenseUrl = LICENSE_URL;

  protected readonly server = httpResource<ServerInfo>(() => apiUrl(this.base, '/server'));
  protected readonly serverVersion = computed(() =>
    this.server.hasValue() ? this.server.value().version : null,
  );
  protected readonly serverSource = computed(() =>
    sourceUrl(SERVER_REPOSITORY, this.serverVersion()),
  );
  protected readonly serverError = computed(() =>
    this.serverVersion() ? null : (this.server.error() ?? null),
  );
}
