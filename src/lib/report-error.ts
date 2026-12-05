// Reports the cause of a handled server-side failure as ONE structured JSON line (visible in Workers Logs and
// `wrangler tail`). Keep this file free of runtime imports (type-only imports are erased) so that Node can import it
// directly (type stripping) from scripts/test-report-error.mjs; use erasable TypeScript syntax only.
//
// Privacy: only an allow-list is ever copied out of an error. Supabase/PostgREST errors carry `details` and `hint`,
// and for CHECK / unique violations `details` embeds the failing row (flashcard text), so those fields, the stack and
// nested causes are never logged. Callers pass ids and counts, never request bodies, source text or e-mails.

const MAX_FIELD_LENGTH = 200;
const EMAIL_PATTERN = /[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:]+/g;

export interface ReportContext {
  route?: string;
  userId?: string | null;
  requestId?: string | null;
  entityId?: string;
  count?: number;
}

export interface RouteContextSource {
  request: { headers: { get(name: string): string | null } };
  locals: { user?: { id: string } | null };
}

/** Caps the length and replaces e-mail-like substrings. */
function sanitize(value: string): string {
  const redacted = value.replace(EMAIL_PATTERN, "[redacted-email]");
  return redacted.length > MAX_FIELD_LENGTH ? `${redacted.slice(0, MAX_FIELD_LENGTH)}…` : redacted;
}

/** Reads a property without letting a hostile getter break reporting. */
function read(source: unknown, key: string): unknown {
  try {
    return (source as Record<string, unknown>)[key];
  } catch {
    return undefined;
  }
}

function describeCause(cause: unknown): Record<string, string | number> | undefined {
  if (cause === null || cause === undefined) return undefined;
  if (typeof cause === "string") return { message: sanitize(cause) };
  if (typeof cause === "number" || typeof cause === "boolean" || typeof cause === "bigint") {
    return { message: String(cause) };
  }
  if (typeof cause !== "object") return undefined;

  const described: Record<string, string | number> = {};
  const name = read(cause, "name");
  const code = read(cause, "code");
  const status = read(cause, "status");
  const message = read(cause, "message");
  if (typeof name === "string") described.name = sanitize(name);
  if (typeof code === "string") described.code = sanitize(code);
  else if (typeof code === "number" && Number.isFinite(code)) described.code = code;
  if (typeof status === "number" && Number.isFinite(status)) described.status = status;
  if (typeof message === "string") described.message = sanitize(message);
  return described;
}

/** Writes one JSON error line. Never throws. */
export function reportError(event: string, cause?: unknown, context: ReportContext = {}): void {
  try {
    const record: Record<string, unknown> = { level: "error", event: sanitize(event) };
    if (typeof context.route === "string") record.route = sanitize(context.route);
    if (typeof context.userId === "string") record.userId = sanitize(context.userId);
    if (typeof context.requestId === "string") record.requestId = sanitize(context.requestId);
    if (typeof context.entityId === "string") record.entityId = sanitize(context.entityId);
    if (typeof context.count === "number" && Number.isFinite(context.count)) record.count = context.count;
    const described = describeCause(cause);
    if (described) record.cause = described;

    // Visible in `wrangler tail` / Workers Logs; fields are allow-listed above.
    // eslint-disable-next-line no-console -- intentional server-side diagnostics
    console.error(JSON.stringify(record));
  } catch {
    try {
      // eslint-disable-next-line no-console -- last resort when the record itself could not be built
      console.error(JSON.stringify({ level: "error", event: "report_error.failed" }));
    } catch {
      // Reporting must never break the request it is describing.
    }
  }
}

/** True for real auth incidents (network, rate limit, 5xx, unknown); false for expected user outcomes. Never throws. */
export function isAuthIncident(error: unknown): boolean {
  if (error === null || error === undefined) return false;
  if (read(error, "name") === "AuthSessionMissingError") return false;
  const status = read(error, "status");
  if (typeof status === "number" && Number.isFinite(status)) {
    if (status === 0 || status === 429 || status >= 500) return true;
    // A gateway rejection (bad or rotated API key) carries no GoTrue error code; real user outcomes do.
    if (status === 401 || status === 403) {
      const code = read(error, "code");
      return typeof code !== "string" || code === "invalid_api_key" || code === "no_api_key";
    }
    return false;
  }
  return true;
}

/** Reports an auth error only when it is an incident (wrong password, anonymous visitors stay silent). Never throws. */
export function reportAuthError(event: string, error: unknown, context?: ReportContext): void {
  if (isAuthIncident(error)) reportError(event, error, context);
}

const lastReportedAt = new Map<string, number>();

/** Like reportAuthError, but at most one line per `event` per `windowMs` per module instance. Never throws. */
export function reportAuthErrorThrottled(
  event: string,
  error: unknown,
  context?: ReportContext,
  windowMs = 60_000,
  now = Date.now(),
): void {
  if (!isAuthIncident(error)) return;
  try {
    const last = lastReportedAt.get(event);
    if (last !== undefined && now - last < windowMs) return;
    lastReportedAt.set(event, now);
  } catch {
    return;
  }
  reportError(event, error, context);
}

const reportedOnce = new Set<string>();

/** Reports the first occurrence of `event` per module instance (isolate); later calls do nothing. Never throws. */
export function reportErrorOnce(event: string, cause?: unknown, context?: ReportContext): void {
  try {
    if (reportedOnce.has(event)) return;
    reportedOnce.add(event);
  } catch {
    return;
  }
  reportError(event, cause, context);
}

/** Shared route / user / request id for a call site; `requestId` comes from Cloudflare's `cf-ray` header. */
export function routeContext(
  source: RouteContextSource,
  route: string,
): { route: string; userId: string | null; requestId: string | null } {
  return {
    route,
    userId: source.locals.user?.id ?? null,
    requestId: source.request.headers.get("cf-ray") ?? null,
  };
}
