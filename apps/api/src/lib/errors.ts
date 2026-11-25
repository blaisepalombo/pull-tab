import type { ApiError, ApiErrorCode } from '@app/shared';
import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** Thrown anywhere in a request; `onError` turns it into an `ApiError` body. */
export class ApiProblem extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: ApiErrorCode,
    message: string,
    readonly details?: Record<string, string>,
  ) {
    super(message);
  }
}

export function errorBody(code: ApiErrorCode, message: string, details?: Record<string, string>): ApiError {
  return { error: details ? { code, message, details } : { code, message } };
}

export function sendError(c: Context, problem: ApiProblem): Response {
  return c.json(errorBody(problem.code, problem.message, problem.details), problem.status);
}

export const unauthorized = (message = 'Sign in required.') => new ApiProblem(401, 'unauthorized', message);
export const notFound = (message = 'Not found.') => new ApiProblem(404, 'not_found', message);
