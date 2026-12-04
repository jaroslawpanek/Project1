// risk: test-plan.md #3 — "Ocena fiszki daje błędny termin następnej powtórki: fiszka znika na tygodnie
//   albo wraca w kółko". Facet covered here: the rendered UI path (review session -> rate API -> database ->
//   next review queue). The SM-2 arithmetic itself belongs to the unit phase (§3 Phase 3), not to this spec.
// seed: tests/e2e/seed.spec.ts
import { test, expect } from "@playwright/test";
import { waitForHydration } from "./helpers/hydration";

const DAY_MS = 86_400_000;

test.describe("risk #3: rating a card in the review session", () => {
  // Unique per run so parallel workers and re-runs never collide; short enough to survive the list's
  // 40-character accessible-name truncation.
  const front = `E2E ocena ${Date.now()}`;
  const back = `Odpowiedź ${Date.now()}`;

  test.afterEach(async ({ page }) => {
    // Cleanup through the UI, every step asserted: a card left behind must turn the run red.
    await page.goto("/dashboard/flashcards");
    await waitForHydration(page);
    await expect(page.getByText(front)).toBeVisible();
    await page.getByRole("button", { name: `Usuń fiszkę: ${front}` }).click();
    await page.getByRole("button", { name: `Potwierdź usunięcie fiszki: ${front}` }).click();
    await expect(page.getByText(front)).toHaveCount(0);
  });

  test("a new card rated 'Dobre' is scheduled about one day ahead and leaves the review queue", async ({ page }) => {
    // Setup: the signed-in user owns one new card that is due now.
    const created = await page.request.post("/api/flashcards", { data: { flashcards: [{ front, back }] } });
    await expect(created).toBeOK();

    // Open the review session; the new card is offered.
    await page.goto("/dashboard/review");
    await waitForHydration(page);
    await expect(page.getByText(front)).toBeVisible();

    // Reveal the answer, then rate it 'Dobre' and capture the scheduling the server returned.
    await page.getByRole("button", { name: "Pokaż odpowiedź" }).click();
    await expect(page.getByText(back)).toBeVisible();
    const before = Date.now();
    const rated = page.waitForResponse(
      (res) => res.url().endsWith("/api/flashcards/rate") && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Dobre" }).click();
    const response = await rated;
    const after = Date.now();

    // SM-2: the first successful repetition is due in 1 day (not minutes, not weeks).
    expect(response.status()).toBe(200);
    const { dueAt, intervalDays } = (await response.json()) as { dueAt: string; intervalDays: number };
    expect(intervalDays).toBe(1);
    const dueMs = Date.parse(dueAt);
    expect(dueMs).toBeGreaterThanOrEqual(before + DAY_MS - 60_000);
    expect(dueMs).toBeLessThanOrEqual(after + DAY_MS + 60_000);

    // The session reports the rating as saved.
    await expect(page.getByRole("status")).toContainText("Koniec sesji — oceniono 1 fiszkę");

    // After a reload the card is no longer due...
    await page.reload();
    await expect(page.getByRole("heading", { name: "Powtórki" })).toBeVisible();
    await expect(page.getByText(front)).toHaveCount(0);

    // ...but it was rescheduled, not lost: it is still in the user's flashcards.
    await page.goto("/dashboard/flashcards");
    await expect(page.getByText(front)).toBeVisible();
  });
});
