// Security review (25 Dec): limits and headers every API response gets, before any route runs.
// - Body size: no request body is read without a limit. A file upload is multipart and may be as large as the file
//   policy allows, but only on a route behind the session gate; everything else is capped small. Upload routes keep
//   their own, stricter limits on top.
// - Headers: the browser must not frame, sniff or leak what the API returns (OWASP secure headers).
import type { MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { filePolicy } from '@ocs/core/files';

/** JSON and forms: far above any real request (a pasted factory list of thousands of devices is under 1 MB). */
export const JSON_BYTES = 5 * 1024 * 1024;
/** The largest attached file plus the form around it. */
export const UPLOAD_BYTES = filePolicy.maxBytes + 64 * 1024;
/** Reachable without a session: they never take a large upload. The market's routes set their own limits. */
const PUBLIC = ['/api/auth/', '/api/invitations/', '/api/hooks/', '/api/v1/', '/mcp', '/.well-known/'];

export function requestLimits(): MiddlewareHandler {
  const limit = (maxSize: number) =>
    bodyLimit({ maxSize, onError: (c) => c.json({ error: 'too_big' }, 413) });
  const [small, upload] = [limit(JSON_BYTES), limit(UPLOAD_BYTES)];
  return async (c, next) => {
    const multipart = (c.req.header('content-type') ?? '').toLowerCase().startsWith('multipart/form-data');
    const open = PUBLIC.some((p) => c.req.path.startsWith(p) || c.req.path === p.replace(/\/$/, ''));
    return (multipart && !open ? upload : small)(c, next);
  };
}

/** No CSP here: a file's bytes carry their own (files.ts); JSON needs none. */
export const apiHeaders = (): MiddlewareHandler =>
  secureHeaders({ xFrameOptions: 'DENY', referrerPolicy: 'strict-origin-when-cross-origin' });
