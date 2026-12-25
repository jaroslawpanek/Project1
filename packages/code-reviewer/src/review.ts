// Recenzja jednego diffa: werdykt razem z danymi o koszcie. Niczego nie wypisuje.
import type { ReviewerAgent } from "./agent.ts";
import type { Review } from "./review-schema.ts";

export async function reviewDiff(agent: ReviewerAgent, diff: string) {
  if (!diff.trim()) {
    throw new Error("Pusty diff: nie ma czego recenzować.");
  }

  const result = await agent.generate({ prompt: diff });
  const review: Review = result.output;

  return {
    review,
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
    // Koszt z finalStep jest pełny tylko przy jednym kroku.
    // Po dodaniu narzędzi trzeba go sumować po wszystkich krokach.
    openrouter: result.finalStep.providerMetadata?.openrouter?.usage,
  };
}
