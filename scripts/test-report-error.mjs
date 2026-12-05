// Unit check for the error-reporting helper (src/lib/report-error.ts). No dependencies, no database:
//   node scripts/test-report-error.mjs
// Node imports the .ts file directly (type stripping), so the helper must stay free of runtime imports.
/* global Request */
import { reportError, routeContext } from "../src/lib/report-error.ts";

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

if (failed > 0) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nAll report-error checks passed");
