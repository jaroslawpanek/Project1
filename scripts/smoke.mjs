// Smoke test: proves the built app, the Cloudflare adapter and the Supabase auth flow still work together.
// Zero dependencies on purpose. Run against a live server: BASE_URL=http://localhost:4321 node scripts/smoke.mjs

import { URL } from "node:url";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:4321";
const email = `smoke-${Date.now()}@example.com`;
const password = "Smoke-Test-Passw0rd!";
const jar = new Map();

function cookieHeader() {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

function storeCookies(response) {
  for (const raw of response.headers.getSetCookie()) {
    const [pair, ...attrs] = raw.split(";");
    const [name, ...rest] = pair.split("=");
    const expired = attrs.some((a) => /max-age=0/i.test(a.trim()));
    if (expired) jar.delete(name.trim());
    else jar.set(name.trim(), rest.join("="));
  }
}

async function request(path, { method = "GET", form, json, origin = BASE_URL } = {}) {
  let body;
  let contentType;
  if (json !== undefined) {
    body = JSON.stringify(json);
    contentType = "application/json";
  } else if (form) {
    body = new URLSearchParams(form).toString();
    contentType = "application/x-www-form-urlencoded";
  }
  const response = await fetch(BASE_URL + path, {
    method,
    redirect: "manual",
    headers: {
      Cookie: cookieHeader(),
      Origin: origin,
      ...(contentType ? { "Content-Type": contentType } : {}),
    },
    body,
  });
  storeCookies(response);
  return { status: response.status, location: response.headers.get("location") ?? "", body: await response.text() };
}

// Id of the card saved during the write-mode steps; read from the rendered list and reused by the delete steps.
let cardId;

// SMOKE_READONLY=1 runs only the steps that need no account (safe against production).
const READONLY = process.env.SMOKE_READONLY === "1";

// Write mode creates accounts and data, so it only runs against a local server unless explicitly allowed.
if (!READONLY && process.env.SMOKE_ALLOW_WRITE !== "1") {
  const { hostname } = new URL(BASE_URL);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(hostname)) {
    console.error(
      `Refusing to run write-mode smoke against non-local host "${hostname}". ` +
        "Use SMOKE_READONLY=1, or set SMOKE_ALLOW_WRITE=1 to override.",
    );
    process.exit(1);
  }
}

// Each step: [name, run, expected, mode] where mode is "all" (default), "readonly" (read-only mode only) or
// "write" (default mode only; creates an account).
const allSteps = [
  ["home renders", () => request("/"), { status: 200 }, "all"],
  ["dashboard redirects anonymous user", () => request("/dashboard"), { status: 302, location: "/auth/signin" }, "all"],
  [
    "review redirects anonymous user",
    () => request("/dashboard/review"),
    { status: 302, location: "/auth/signin" },
    "all",
  ],
  [
    "generate API rejects anonymous user",
    () => request("/api/flashcards/generate", { method: "POST", json: { text: "smoke" } }),
    { status: 401 },
    "readonly",
  ],
  [
    "delete API rejects anonymous user",
    () =>
      request("/api/flashcards", {
        method: "DELETE",
        json: { ids: ["00000000-0000-4000-8000-000000000000"] },
      }),
    { status: 401 },
    "readonly",
  ],
  [
    "update API rejects anonymous user",
    () =>
      request("/api/flashcards", {
        method: "PATCH",
        json: { id: "00000000-0000-4000-8000-000000000000", front: "f", back: "b" },
      }),
    { status: 401 },
    "readonly",
  ],
  [
    "rate API rejects anonymous user",
    () =>
      request("/api/flashcards/rate", {
        method: "POST",
        json: { id: "00000000-0000-4000-8000-000000000000", grade: "good" },
      }),
    { status: 401 },
    "readonly",
  ],
  [
    "signup creates account",
    () => request("/api/auth/signup", { method: "POST", form: { email, password } }),
    { status: 302, location: "/auth/confirm-email" },
    "write",
  ],
  [
    "signin rejects wrong password",
    () => request("/api/auth/signin", { method: "POST", form: { email, password: "wrong" } }),
    { status: 302, location: "/auth/signin?error=" },
    "write",
  ],
  [
    "signin accepts correct password",
    () => request("/api/auth/signin", { method: "POST", form: { email, password } }),
    { status: 302, location: "/" },
    "write",
  ],
  ["dashboard renders for signed-in user", () => request("/dashboard"), { status: 200 }, "write"],
  [
    "save API stores a flashcard",
    () =>
      request("/api/flashcards", {
        method: "POST",
        json: { flashcards: [{ front: "smoke front", back: "smoke back" }] },
      }),
    { status: 201 },
    "write",
  ],
  [
    "my flashcards lists the saved card",
    async () => {
      const res = await request("/dashboard/flashcards");
      cardId = /data-flashcard-id="([0-9a-f-]{36})"/.exec(res.body)?.[1];
      // Report an impossible status when no card id was found, so the delete steps below fail loudly.
      return cardId ? res : { ...res, status: 0 };
    },
    { status: 200 },
    "write",
  ],
  [
    "review session includes the saved card",
    async () => {
      const res = await request("/dashboard/review");
      // A fresh card is due immediately (due_at = insert time). The island renders only the first due card, so this
      // relies on the fresh account created above having no other cards. Report an impossible status when the id
      // is missing.
      return cardId && res.body.includes(`data-review-card-id="${cardId}"`) ? res : { ...res, status: 0 };
    },
    { status: 200 },
    "write",
  ],
  // The rating steps below rely on the fresh account created above: the card is due and never rated before.
  [
    "rate API rejects an invalid grade",
    () => request("/api/flashcards/rate", { method: "POST", json: { id: cardId, grade: "perfect" } }),
    { status: 400 },
    "write",
  ],
  [
    "rate API rejects a foreign origin",
    () =>
      request("/api/flashcards/rate", {
        method: "POST",
        json: { id: cardId, grade: "good" },
        origin: "https://evil.example.com",
      }),
    { status: 403 },
    "write",
  ],
  [
    "rate API returns 404 for an unknown card",
    () =>
      request("/api/flashcards/rate", {
        method: "POST",
        json: { id: "00000000-0000-4000-8000-000000000000", grade: "good" },
      }),
    { status: 404 },
    "write",
  ],
  [
    "rate API reschedules the card",
    async () => {
      const res = await request("/api/flashcards/rate", { method: "POST", json: { id: cardId, grade: "good" } });
      let dueAt;
      try {
        dueAt = Date.parse(JSON.parse(res.body).dueAt);
      } catch {
        dueAt = NaN;
      }
      // The first "good" rating schedules the card 1 day ahead; report an impossible status otherwise.
      return dueAt >= Date.now() + 23 * 3_600_000 ? res : { ...res, status: 0 };
    },
    { status: 200 },
    "write",
  ],
  [
    "review session no longer offers the rated card",
    async () => {
      const res = await request("/dashboard/review");
      const ok = !res.body.includes(`data-review-card-id="${cardId}"`) && res.body.includes("Brak fiszek do powtórki");
      return ok ? res : { ...res, status: 0 };
    },
    { status: 200 },
    "write",
  ],
  [
    "rate API rejects rating the same card twice",
    () => request("/api/flashcards/rate", { method: "POST", json: { id: cardId, grade: "good" } }),
    { status: 409 },
    "write",
  ],
  [
    "update API edits the card",
    () => request("/api/flashcards", { method: "PATCH", json: { id: cardId, front: "smoke edited", back: "b" } }),
    { status: 200 },
    "write",
  ],
  [
    "delete API deletes the card",
    () => request("/api/flashcards", { method: "DELETE", json: { ids: [cardId] } }),
    { status: 200 },
    "write",
  ],
  [
    "delete API returns 404 for the deleted card",
    () => request("/api/flashcards", { method: "DELETE", json: { ids: [cardId] } }),
    { status: 404 },
    "write",
  ],
  [
    "signout clears session",
    () => request("/api/auth/signout", { method: "POST" }),
    { status: 302, location: "/" },
    "write",
  ],
  [
    "dashboard redirects after signout",
    () => request("/dashboard"),
    { status: 302, location: "/auth/signin" },
    "write",
  ],
];

const steps = allSteps.filter(([, , , mode]) => mode === "all" || mode === (READONLY ? "readonly" : "write"));

console.log(`Smoke mode: ${READONLY ? "read-only (no accounts created)" : "default"}  target: ${BASE_URL}`);

let failed = 0;
for (const [name, run, expected] of steps) {
  const actual = await run();
  const ok =
    actual.status === expected.status &&
    (expected.location === undefined || actual.location.startsWith(expected.location));
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  -> ${actual.status} ${actual.location}`);
  if (!ok) {
    failed++;
    console.log(`      expected ${expected.status} ${expected.location ?? ""}`);
  }
}

console.log(failed ? `\n${failed} step(s) failed` : "\nAll smoke steps passed");
process.exit(failed ? 1 : 0);
