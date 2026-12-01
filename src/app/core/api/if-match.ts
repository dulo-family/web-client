import { HttpHeaders } from '@angular/common/http';

/**
 * The `If-Match` header for a change to a record read at `version`. The server's ETag is the
 * body's `version` in quotes, so the version from the body is enough. A record changed in the
 * meantime answers 412 `concurrent-modification`: show it with `<dulo-problem-alert>`, whose
 * Reload loads the current version.
 */
export function ifMatch(version: number): HttpHeaders {
  return new HttpHeaders({ 'If-Match': `"${version}"` });
}
