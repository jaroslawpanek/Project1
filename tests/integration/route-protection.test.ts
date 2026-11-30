import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAccount, type Account } from "./helpers/accounts";
import { createHttpClient } from "./helpers/http";

// Anonymous access (test-plan risk #7): no session reaches protected pages or API endpoints.

const SIGNIN = "/auth/signin";

// Text that only appears on authenticated dashboard views (nav, headings, sign-out button).
const AUTH_ONLY_MARKERS = ["Wyloguj", "Generuj fiszki", "Moje fiszki", "Powtórki"];

const protectedPages = ["/dashboard", "/dashboard/flashcards", "/dashboard/review"];

const UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";

const apiEndpoints = [
  { method: "POST", path: "/api/flashcards", json: { flashcards: [{ front: "f", back: "b" }] } },
  { method: "DELETE", path: "/api/flashcards", json: { ids: [UNKNOWN_ID] } },
  { method: "POST", path: "/api/flashcards/rate", json: { id: UNKNOWN_ID, grade: "good" } },
  { method: "POST", path: "/api/flashcards/generate", json: { text: "anonymous text" } },
];

// Variants of the protected paths. The invariant is not a specific status but "an anonymous client never receives
// protected page content": either a redirect to sign-in, or any other response without authenticated-only markers.
const variants = [
  "/Dashboard",
  "/DASHBOARD/flashcards",
  "//dashboard",
  "//dashboard/flashcards",
  "/%64ashboard",
  "/dashboard/",
  "/dashboard/flashcards/",
  "/dashboard/review/",
  "/dashboard?x=1",
  "/dashboard/review?next=/dashboard",
  "/dashboard/Flashcards",
  "/dashboard%2Fflashcards",
];

describe("route protection (anonymous)", () => {
  describe("protected pages", () => {
    it.each(protectedPages)("GET %s redirects to sign-in", async (path) => {
      const res = await createHttpClient().request(path);
      expect(res.status).toBe(302);
      expect(res.location.startsWith(SIGNIN)).toBe(true);
    });
  });

  describe("API endpoints", () => {
    it.each(apiEndpoints)("anonymous $method $path returns 401", async ({ method, path, json }) => {
      const res = await createHttpClient().request(path, { method, json });
      expect(res.status).toBe(401);
    });
  });

  describe("public pages", () => {
    it.each(["/", SIGNIN])("GET %s stays reachable", async (path) => {
      const res = await createHttpClient().request(path);
      expect(res.status).toBe(200);
    });
  });

  describe("URL variants", () => {
    it.each(variants)("anonymous GET %s never serves protected content", async (path) => {
      const res = await createHttpClient().request(path);
      if (res.status >= 300 && res.status < 400) {
        expect(res.location.startsWith(SIGNIN)).toBe(true);
      }
      for (const marker of AUTH_ONLY_MARKERS) {
        expect(res.body).not.toContain(marker);
      }
    });
  });

  describe("marker positive control", () => {
    let account: Account;

    beforeAll(async () => {
      account = await createAccount("route-protection");
    });

    afterAll(async () => {
      await account.cleanup();
    });

    // Proves the markers above exist in real authenticated pages, so the "absent" checks are not vacuous.
    // createAccount already covers the http sign-in (302 to "/"); here the resulting session must open the pages.
    it("a signed-in account sees the markers on the protected pages", async () => {
      const dashboard = await account.http.request("/dashboard");
      expect(dashboard.status).toBe(200);
      expect(dashboard.body).toContain("Wyloguj");
      expect(dashboard.body).toContain("Generuj fiszki");

      const cards = await account.http.request("/dashboard/flashcards");
      expect(cards.status).toBe(200);
      expect(cards.body).toContain("Moje fiszki");

      const review = await account.http.request("/dashboard/review");
      expect(review.status).toBe(200);
      expect(review.body).toContain("Powtórki");
    });
  });
});
