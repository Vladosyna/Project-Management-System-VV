// Maps errors to HTTP. Domain errors keep their message and SOP clause; anything else becomes a bare 500
// (details stay in the server log, never in the response).
import { ProposalPointsExceeded } from '@ocs/core/quotations';
import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { DomainError, RuleViolation, ValidationFailed } from '@ocs/core/kernel';

const statusOf: Record<DomainError['code'], ContentfulStatusCode> = {
  not_found: 404,
  forbidden: 403,
  rule_violation: 422,
  conflict: 409,
  validation_failed: 400,
};

export function errorResponse(err: unknown, c: Context): Response {
  if (err instanceof DomainError) {
    return c.json(
      {
        error: err.code,
        message: err.message,
        ...(err instanceof RuleViolation ? { clause: err.clause } : {}),
        ...(err instanceof ProposalPointsExceeded ? { pointNos: err.pointNos } : {}),
        ...(err instanceof ValidationFailed ? { issues: err.issues } : {}),
      },
      statusOf[err.code],
    );
  }
  // c.req.json() on a body that is not JSON: the caller's mistake, not ours (security review, 25 Dec).
  if (err instanceof SyntaxError) {
    return c.json({ error: 'invalid_json', message: 'The request body is not valid JSON' }, 400);
  }
  // A character no text can hold (NUL), refused by PostgreSQL: the caller's mistake too.
  if (
    err instanceof Error &&
    ['22021', '22P05'].includes((err.cause as { code?: string } | undefined)?.code ?? '')
  )
    return c.json(
      { error: 'validation_failed', message: 'The text has a character that cannot be stored' },
      400,
    );
  if (isApiError(err)) {
    return c.json({ error: 'auth', message: err.message }, err.statusCode as ContentfulStatusCode);
  }
  console.error(JSON.stringify({ level: 'error', msg: 'unhandled', error: logText(err) }));
  return c.json({ error: 'internal' }, 500);
}

function isApiError(err: unknown): err is { statusCode: number; message: string } {
  return (
    typeof err === 'object' &&
    err !== null &&
    'statusCode' in err &&
    typeof err.statusCode === 'number' &&
    err.statusCode >= 400 &&
    err.statusCode < 500
  );
}

/**
 * Security review (25 Dec): a failed query's message carries its parameters (Drizzle: "Failed query: … params: …"),
 * which may be a person's e-mail, name or phone. The log keeps the query and the cause, never the values.
 */
export function logText(err: unknown): string {
  const text = String(err).replace(/\nparams:[\s\S]*$/, '\nparams: <hidden>');
  const cause = err instanceof Error && err.cause instanceof Error ? ` — cause: ${err.cause.message}` : '';
  return `${text}${cause}`.slice(0, 2000);
}
