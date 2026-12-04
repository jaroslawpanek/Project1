import type { Page } from "@playwright/test";

/**
 * Resolves once every Astro island on the page has hydrated. A React island (review session, flashcard list)
 * drops clicks made before it hydrates, so call this before the first interaction with one.
 */
export async function waitForHydration(page: Page): Promise<void> {
  await page.waitForFunction(() => !document.querySelector("astro-island[ssr]"));
}
