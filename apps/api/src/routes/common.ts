import { OpenAPIHono } from '@hono/zod-openapi';
import type { AppEnv } from '../context';
import { ApiProblem } from '../lib/errors';
import { ApiErrorSchema } from '../schemas';

const ERROR_DESCRIPTIONS = {
  400: 'Invalid input (`validation_failed`, `invalid_barcode`)',
  401: 'Not signed in or the token is invalid',
  404: 'Not found',
  409: 'Conflict',
  413: 'The body is too large',
  415: 'Unsupported content type',
  429: 'Too many requests',
} as const;

type ErrorStatus = keyof typeof ERROR_DESCRIPTIONS;
type ErrorResponse = { description: string; content: { 'application/json': { schema: typeof ApiErrorSchema } } };

/** OpenAPI response entries for the error statuses a route can return. */
export function errorResponses<S extends ErrorStatus>(...statuses: S[]): Record<S, ErrorResponse> {
  return Object.fromEntries(
    statuses.map((status) => [
      status,
      { description: ERROR_DESCRIPTIONS[status], content: { 'application/json': { schema: ApiErrorSchema } } },
    ]),
  ) as unknown as Record<S, ErrorResponse>;
}

export const jsonBody = <T>(schema: T) => ({ content: { 'application/json': { schema } }, required: true });

/** A router whose zod validation failures become 400 `validation_failed` ApiErrors. */
export function router() {
  return new OpenAPIHono<AppEnv>({
    defaultHook: (result) => {
      if (result.success) return;
      const details: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = issue.path.length > 0 ? issue.path.join('.') : '_';
        details[key] ??= issue.message;
      }
      throw new ApiProblem(400, 'validation_failed', 'The request is invalid.', details);
    },
  });
}

export const bearer = [{ bearerAuth: [] }];
