import { HttpErrorResponse } from '@angular/common/http';

/** An RFC 9457 problem as the server sends it, or one made up for errors that aren't problems. */
export interface Problem {
  readonly type: string;
  readonly status: number;
  readonly title?: string;
  readonly detail?: string;
  /** Extension members, e.g. `users` of `role-in-use`. */
  readonly [extension: string]: unknown;
}

export const PROBLEM_TYPE_PREFIX = 'urn:dulo:problem:';
/** The request never got an answer: offline, server down or blocked by CORS. */
export const NETWORK_PROBLEM = `${PROBLEM_TYPE_PREFIX}network`;
/**
 * A proxy answered for the server (502, 503 or 504 without a problem document): it isn't running,
 * or is still starting, as for about 20 seconds after the image starts.
 */
export const UNAVAILABLE_PROBLEM = `${PROBLEM_TYPE_PREFIX}unavailable`;
/** An answer that isn't a problem document. */
export const UNKNOWN_PROBLEM = 'about:blank';

const GATEWAY_STATUSES = new Set([502, 503, 504]);

/** Turns any error from HttpClient into a problem. */
export function toProblem(error: unknown): Problem {
  if (!(error instanceof HttpErrorResponse)) {
    return { type: UNKNOWN_PROBLEM, status: 0 };
  }
  if (error.status === 0) {
    return { type: NETWORK_PROBLEM, status: 0 };
  }
  const body: unknown = error.error;
  if (isProblemBody(body)) {
    return { ...body, status: body.status ?? error.status };
  }
  if (GATEWAY_STATUSES.has(error.status)) {
    return { type: UNAVAILABLE_PROBLEM, status: error.status };
  }
  return { type: UNKNOWN_PROBLEM, status: error.status, title: error.statusText || undefined };
}

/** The short name of a Dulo problem type (`setup-required`), or null for other types. */
export function problemCode(problem: Problem): string | null {
  return problem.type.startsWith(PROBLEM_TYPE_PREFIX)
    ? problem.type.slice(PROBLEM_TYPE_PREFIX.length)
    : null;
}

/** Whether the server couldn't be asked at all (no answer, or a proxy answered for it). */
export function isServerUnreachable(error: unknown): boolean {
  const type = toProblem(error).type;
  return type === NETWORK_PROBLEM || type === UNAVAILABLE_PROBLEM;
}

export function isProblem(error: unknown, code: string): boolean {
  return problemCode(toProblem(error)) === code;
}

function isProblemBody(body: unknown): body is Problem & { status?: number } {
  return (
    typeof body === 'object' &&
    body !== null &&
    typeof (body as { type?: unknown }).type === 'string'
  );
}
