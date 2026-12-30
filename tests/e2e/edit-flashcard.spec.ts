// risk: a user fixes a saved card and the change is lost, or editing is not reachable from the list.
// seed: tests/e2e/seed.spec.ts
import { test, expect } from "@playwright/test";
import { waitForHydration } from "./helpers/hydration";

test.describe("editing a saved flashcard", () => {
  // Own account, not the shared E2E user: a card created there would enter that user's review queue while
  // review-rating.spec.ts runs in parallel. Needs email confirmation off (the local Supabase default).
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(async ({ page, baseURL }) => {
    const form = { email: `e2e-edit-${Date.now()}@example.com`, password: `Edit-${crypto.randomUUID()}` };
    const headers = { Origin: baseURL ?? "" };
    await page.request.post("/api/auth/signup", { form, headers });
    await page.request.post("/api/auth/signin", { form, headers });
  });

  const front = `E2E edycja ${Date.now()}`;
  const edited = `E2E po edycji ${Date.now()}`;

  test.afterEach(async ({ page }) => {
    await page.goto("/dashboard/flashcards");
    await waitForHydration(page);
    await page.getByRole("button", { name: `Usuń fiszkę: ${edited}` }).click();
    await page.getByRole("button", { name: `Potwierdź usunięcie fiszki: ${edited}` }).click();
    await expect(page.getByText(edited)).toHaveCount(0);
  });

  test("the new text is still there after a reload", async ({ page }) => {
    const created = await page.request.post("/api/flashcards", {
      data: { flashcards: [{ front, back: "Odpowiedź" }] },
    });
    await expect(created).toBeOK();

    await page.goto("/dashboard/flashcards");
    await waitForHydration(page);
    await page.getByRole("button", { name: `Edytuj fiszkę: ${front}` }).click();
    const form = page.getByRole("form", { name: `Edycja fiszki: ${front}` });
    await form.getByLabel("Przód").fill(edited);
    await form.getByRole("button", { name: "Zapisz" }).click();
    await expect(form).toHaveCount(0);

    await page.reload();
    await expect(page.getByText(edited)).toBeVisible();
    await expect(page.getByText(front)).toHaveCount(0);
  });
});
