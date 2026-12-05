// Unit check for the error-reporting helper (src/lib/report-error.ts). No dependencies, no database:
//   node scripts/test-report-error.mjs
// Node imports the .ts file directly (type stripping), so the helper must stay free of runtime imports.
/* global Request */
// Namespace import: a missing export must fail the new checks individually, not crash the script with a SyntaxError.
import * as helper from "../src/lib/report-error.ts";

const { reportError, routeContext } = helper;

let failed = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? ` (${extra})` : ""}`);
  if (!ok) failed++;
};

/** Runs fn with console.error captured; returns the captured lines. */
function capture(fn) {
  const lines = [];
  const original = console.error;
  console.error = (...args) => lines.push(args.join(" "));
  try {
    fn();
  } finally {
    console.error = original;
  }
  return lines;
}

const ctx = { route: "POST /api/flashcards", userId: "11111111-1111-1111-1111-111111111111", requestId: "ray-1" };

// 1. One parseable JSON line with the expected shape.
{
  const lines = capture(() =>
    reportError(
      "flashcards.save_failed",
      { name: "PostgrestError", code: "42501", message: "permission denied" },
      { ...ctx, count: 3 },
    ),
  );
  const record = lines.length === 1 ? JSON.parse(lines[0]) : null;
  check("writes exactly one line", lines.length === 1, `${lines.length} lines`);
  check(
    "line is valid JSON with level, event and context",
    record?.level === "error" &&
      record?.event === "flashcards.save_failed" &&
      record?.route === ctx.route &&
      record?.userId === ctx.userId &&
      record?.requestId === "ray-1" &&
      record?.count === 3,
  );
  check(
    "cause keeps name, code and message",
    record?.cause?.name === "PostgrestError" &&
      record?.cause?.code === "42501" &&
      record?.cause?.message === "permission denied",
  );
}

// 2. Allow-list: details, hint, stack and nested cause never appear (details can embed the failing row).
{
  const secret = "Failing row contains (SECRET-FLASHCARD-TEXT)";
  const error = Object.assign(new Error("new row violates check constraint"), {
    code: "23514",
    details: secret,
    hint: "HINT-SECRET",
    cause: new Error("NESTED-SECRET"),
  });
  const out = capture(() => reportError("flashcards.save_failed", error, ctx)).join("\n");
  check("details are not logged", !out.includes("SECRET-FLASHCARD-TEXT"));
  check("hint is not logged", !out.includes("HINT-SECRET"));
  check("nested cause is not logged", !out.includes("NESTED-SECRET"));
  check("stack is not logged", !out.includes("stack") && !out.includes("    at "));
  check("code and message survive", out.includes("23514") && out.includes("new row violates check constraint"));
}

// 3. Context is allow-listed too: unknown keys (e.g. request bodies) are dropped.
{
  const out = capture(() => reportError("x", undefined, { ...ctx, body: "BODY-SECRET", text: "SOURCE-SECRET" })).join(
    "\n",
  );
  check("unknown context keys are dropped", !out.includes("BODY-SECRET") && !out.includes("SOURCE-SECRET"));
}

// 4. E-mail redaction and truncation.
{
  const redacted = capture(() =>
    reportError("auth", { message: "User jan.kowalski@example.com not allowed" }, ctx),
  ).join("\n");
  check(
    "e-mail in message is redacted",
    !redacted.includes("jan.kowalski@example.com") && redacted.includes("[redacted-email]"),
  );
  const long = capture(() => reportError("x", { message: "a".repeat(5000) }, ctx))[0];
  check(
    "long message is truncated",
    JSON.parse(long).cause.message.length <= 201,
    `${JSON.parse(long).cause.message.length} chars`,
  );
}

// 5. Hostile causes never throw and still produce a line.
{
  const circular = { name: "Loop" };
  circular.self = circular;
  const throwingGetter = {
    get message() {
      throw new Error("getter boom");
    },
    name: "Getter",
  };
  const cases = [
    ["string cause", "plain failure"],
    ["undefined cause", undefined],
    ["null cause", null],
    ["number cause", 42],
    ["circular cause", circular],
    ["throwing getter", throwingGetter],
  ];
  for (const [name, cause] of cases) {
    let threw = false;
    const lines = capture(() => {
      try {
        reportError("x", cause, ctx);
      } catch {
        threw = true;
      }
    });
    check(`${name} does not throw`, !threw && lines.length === 1);
    check(
      `${name} yields valid JSON`,
      (() => {
        try {
          JSON.parse(lines[0]);
          return true;
        } catch {
          return false;
        }
      })(),
    );
  }
  const bad = capture(() => reportError("x", new Error("e"), { route: "r", count: Number.NaN }));
  check("non-finite count is ignored", !("count" in JSON.parse(bad[0])));
}

// 6. routeContext reads cf-ray and the user id and tolerates a missing user.
{
  const withRay = routeContext(
    { request: new Request("http://x/", { headers: { "cf-ray": "abc-WAW" } }), locals: { user: { id: "u1" } } },
    "GET /r",
  );
  check(
    "routeContext reads cf-ray and user id",
    withRay.route === "GET /r" && withRay.userId === "u1" && withRay.requestId === "abc-WAW",
  );
  const anonymous = routeContext({ request: new Request("http://x/"), locals: {} }, "GET /r");
  check("routeContext tolerates a missing user and header", anonymous.userId === null && anonymous.requestId === null);
  const nullUser = routeContext({ request: new Request("http://x/"), locals: { user: null } }, "GET /r");
  check("routeContext tolerates a null user", nullUser.userId === null);
}

/** Runs a check body; a throw (including a missing export) is recorded as a failed check, not a crash. */
function run(name, body) {
  try {
    check(name, body() === true);
  } catch (error) {
    check(name, false, error instanceof Error ? error.message : String(error));
  }
}
const need = (name) => {
  if (typeof helper[name] !== "function") throw new Error(`missing export: ${name}`);
  return helper[name];
};

// 7. isAuthIncident separates expected auth outcomes from incidents.
{
  const sessionMissing = (status) => {
    const error = new Error("Auth session missing!");
    error.name = "AuthSessionMissingError";
    if (status !== undefined) error.status = status;
    return error;
  };
  const withStatus = (status, code) => Object.assign(new Error("auth"), { status, code });
  const throwingStatus = {
    get status() {
      throw new Error("getter boom");
    },
    get name() {
      throw new Error("getter boom");
    },
  };

  run("isAuthIncident: null is not an incident", () => need("isAuthIncident")(null) === false);
  run("isAuthIncident: undefined is not an incident", () => need("isAuthIncident")(undefined) === false);
  run(
    "isAuthIncident: AuthSessionMissingError without status is expected",
    () => need("isAuthIncident")(sessionMissing()) === false,
  );
  run(
    "isAuthIncident: AuthSessionMissingError with status is expected",
    () => need("isAuthIncident")(sessionMissing(400)) === false,
  );
  run(
    "isAuthIncident: 400 invalid_credentials is expected",
    () => need("isAuthIncident")(withStatus(400, "invalid_credentials")) === false,
  );
  run(
    "isAuthIncident: 422 weak_password is expected",
    () => need("isAuthIncident")(withStatus(422, "weak_password")) === false,
  );
  run("isAuthIncident: 403 bad_jwt is expected", () => need("isAuthIncident")(withStatus(403, "bad_jwt")) === false);
  run("isAuthIncident: 401 without code is an incident", () => need("isAuthIncident")(withStatus(401)) === true);
  run("isAuthIncident: 403 without code is an incident", () => need("isAuthIncident")(withStatus(403)) === true);
  run(
    "isAuthIncident: 401 invalid_api_key is an incident",
    () => need("isAuthIncident")(withStatus(401, "invalid_api_key")) === true,
  );
  for (const status of [500, 502, 503, 429, 0]) {
    run(`isAuthIncident: status ${status} is an incident`, () => need("isAuthIncident")(withStatus(status)) === true);
  }
  run(
    "isAuthIncident: plain Error without status is an incident",
    () => need("isAuthIncident")(new Error("boom")) === true,
  );
  run("isAuthIncident: string error is an incident", () => need("isAuthIncident")("fetch failed") === true);
  run("isAuthIncident: throwing getter does not throw", () => {
    const fn = need("isAuthIncident");
    try {
      return typeof fn(throwingStatus) === "boolean";
    } catch {
      return false;
    }
  });
}

// 8. reportAuthError reports incidents only.
{
  const expected = Object.assign(new Error("Invalid login credentials"), { status: 400, code: "invalid_credentials" });
  run(
    "reportAuthError: expected error writes zero lines",
    () => capture(() => need("reportAuthError")("auth.expected", expected, ctx)).length === 0,
  );

  const incident = Object.assign(new Error("upstream down"), {
    name: "AuthRetryableFetchError",
    status: 503,
    code: "upstream",
  });
  const lines = capture(() => {
    try {
      need("reportAuthError")("auth.incident", incident, ctx);
    } catch {
      // surfaced below via the line count
    }
  });
  run("reportAuthError: incident writes exactly one line", () => lines.length === 1);
  run("reportAuthError: incident line has event, context and cause fields", () => {
    const record = JSON.parse(lines[0]);
    return (
      record.event === "auth.incident" &&
      record.route === ctx.route &&
      record.userId === ctx.userId &&
      record.requestId === ctx.requestId &&
      record.cause?.status === 503 &&
      record.cause?.code === "upstream" &&
      record.cause?.name === "AuthRetryableFetchError"
    );
  });
  run("reportAuthError: e-mail in message is redacted", () => {
    const out = capture(() =>
      need("reportAuthError")("auth.email", { status: 500, message: "User jan.kowalski@example.com failed" }, ctx),
    ).join("\n");
    return out.includes("[redacted-email]") && !out.includes("jan.kowalski@example.com");
  });
}

// 9. reportErrorOnce reports the first occurrence of an event only. The module is shared, so every case uses its own event.
{
  run("reportErrorOnce: three calls with one event write one line", () => {
    const once = need("reportErrorOnce");
    return (
      capture(() => {
        once("once.triple", new Error("a"), ctx);
        once("once.triple", new Error("b"), ctx);
        once("once.triple", new Error("c"), ctx);
      }).length === 1
    );
  });
  run("reportErrorOnce: a different event writes its own line", () => {
    const once = need("reportErrorOnce");
    const lines = capture(() => {
      once("once.first", new Error("a"), ctx);
      once("once.second", new Error("b"), ctx);
    });
    return (
      lines.length === 2 && JSON.parse(lines[0]).event === "once.first" && JSON.parse(lines[1]).event === "once.second"
    );
  });
  run("reportErrorOnce: context fields appear in the line", () => {
    const once = need("reportErrorOnce");
    const lines = capture(() => once("once.context", new Error("a"), { ...ctx, count: 2 }));
    const record = lines.length === 1 ? JSON.parse(lines[0]) : null;
    return (
      record?.event === "once.context" &&
      record?.route === ctx.route &&
      record?.userId === ctx.userId &&
      record?.requestId === ctx.requestId &&
      record?.count === 2
    );
  });
  run("reportErrorOnce: circular values in read fields do not throw and still write one valid line", () => {
    const once = need("reportErrorOnce");
    const loop = { name: "Loop" };
    loop.self = loop;
    const hostile = { name: "AuthApiError", status: 500, message: loop, code: loop };
    let threw = false;
    const lines = capture(() => {
      try {
        once("once.circular", hostile, ctx);
      } catch {
        threw = true;
      }
    });
    const record = lines.length === 1 ? JSON.parse(lines[0]) : null;
    return !threw && record?.event === "once.circular" && record?.cause?.status === 500;
  });
  run("reportErrorOnce: undefined cause does not throw", () => {
    const once = need("reportErrorOnce");
    let threw = false;
    capture(() => {
      try {
        once("once.undefined", undefined, ctx);
      } catch {
        threw = true;
      }
    });
    return !threw;
  });
}

// 10. reportAuthErrorThrottled: at most one line per event per window. The clock is injected; every case uses its own event.
{
  const incident = { name: "AuthRetryableFetchError", status: 0, message: "Network connection lost." };
  const callAt = (event, error, now, windowMs = 60_000) =>
    capture(() => need("reportAuthErrorThrottled")(event, error, ctx, windowMs, now));

  run("reportAuthErrorThrottled: expected error writes nothing", () => {
    const lines = callAt("thr.expected", { name: "AuthApiError", status: 400, code: "invalid_credentials" }, 1_000);
    return lines.length === 0;
  });
  run("reportAuthErrorThrottled: first incident in the window is reported with context", () => {
    const lines = callAt("thr.first", incident, 1_000);
    const record = lines.length === 1 ? JSON.parse(lines[0]) : null;
    return (
      record?.event === "thr.first" &&
      record?.route === ctx.route &&
      record?.requestId === ctx.requestId &&
      record?.cause?.status === 0
    );
  });
  run("reportAuthErrorThrottled: second incident inside the window is silent", () => {
    const first = callAt("thr.window", incident, 1_000);
    const second = callAt("thr.window", incident, 1_000 + 59_999);
    return first.length === 1 && second.length === 0;
  });
  run("reportAuthErrorThrottled: reports again once the window has passed", () => {
    const first = callAt("thr.again", incident, 1_000);
    const second = callAt("thr.again", incident, 1_000 + 60_000);
    return first.length === 1 && second.length === 1;
  });
  run("reportAuthErrorThrottled: different events have independent windows", () => {
    const a = callAt("thr.a", incident, 1_000);
    const b = callAt("thr.b", incident, 1_001);
    return a.length === 1 && b.length === 1;
  });
  run("reportAuthErrorThrottled: an expected error does not open a window", () => {
    const silent = callAt("thr.gate", { status: 400, code: "invalid_credentials" }, 1_000);
    const reported = callAt("thr.gate", incident, 1_001);
    return silent.length === 0 && reported.length === 1;
  });
}

if (failed > 0) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nAll report-error checks passed");
