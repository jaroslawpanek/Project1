// Punkt wejścia recenzenta: diff na stdin, werdykt JSON na stdout, zużycie i koszt na stderr.
import { text } from "node:stream/consumers";
import { createReviewerAgent, createReviewModel, DEFAULT_MODEL } from "./agent.ts";
import { reviewDiff } from "./review.ts";

const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) {
  console.error("Brak OPENROUTER_API_KEY. Skopiuj .env.example do .env i uzupełnij klucz.");
  process.exit(1);
}

const diff = process.stdin.isTTY ? "" : await text(process.stdin);
if (!diff.trim()) {
  console.error("Brak diffa na wejściu. Użycie: git diff | npm run --silent review");
  process.exit(1);
}

const modelId = process.env.REVIEW_MODEL || DEFAULT_MODEL;
const agent = createReviewerAgent({ model: createReviewModel(apiKey, modelId) });
const { review, ...usage } = await reviewDiff(agent, diff);

console.error(JSON.stringify({ model: modelId, ...usage }));
console.log(JSON.stringify(review, null, 2));
