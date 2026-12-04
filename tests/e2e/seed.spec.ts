// Seed for /10x-e2e. Origin: context/foundation/test-plan.md risk #7
// ("Wylogowany użytkownik wchodzi na chronione widoki po zmianie auth/middleware").
// Pattern for every generated test: role-based locators, wait-for-state, isolated test,
// name bound to a risk. Neither test creates data, so there is nothing to clean up;
// and neither signs the shared E2E user out (sign-out revokes the saved session).
import { test, expect } from "@playwright/test";

const PROTECTED_VIEWS = [
  { path: "/dashboard", name: "dashboard" },
  { path: "/dashboard/flashcards", name: "my flashcards" },
  { path: "/dashboard/review", name: "review session" },
];

test.describe("risk #7: protected views need a session", () => {
  test.describe("anonymous visitor", () => {
    // The risk IS the signed-out path, so opt out of the saved session explicitly.
    test.use({ storageState: { cookies: [], origins: [] } });

    for (const { path, name } of PROTECTED_VIEWS) {
      test(`is redirected from ${name} to the sign-in page`, async ({ page }) => {
        await page.goto(path);

        await page.waitForURL("**/auth/signin");
        await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
      });
    }
  });

  test.describe("signed-in user (positive control)", () => {
    // Without this, the redirect tests above would also pass if every protected view were broken.
    for (const { path, name } of PROTECTED_VIEWS) {
      test(`reaches ${name} without being redirected`, async ({ page }) => {
        await page.goto(path);

        await expect(page).toHaveURL(new RegExp(`${path}$`));
        await expect(page.getByRole("heading", { name: "Sign in" })).toBeHidden();
      });
    }
  });
});
