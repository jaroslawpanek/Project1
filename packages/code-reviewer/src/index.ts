// Punkt wejścia recenzenta: diff na stdin, tytuł i opis PR z PR_TITLE i PR_BODY, werdykt JSON na stdout, zużycie i koszt na stderr.
import { text } from "node:stream/consumers";
import { APICallError, RetryError } from "ai";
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
try {
  const { review } = await reviewDiff(
    agent,
    { diff, title: process.env.PR_TITLE, body: process.env.PR_BODY },
    (usage) => console.error(JSON.stringify({ model: modelId, ...usage })),
  );
  console.log(JSON.stringify(review, null, 2));
} catch (error) {
  // Bez całego obiektu błędu: APICallError niesie treść żądania, czyli prompt i diff.
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  const status = APICallError.isInstance(cause) ? ` (HTTP ${cause.statusCode})` : "";
  const reason = cause instanceof Error ? `${cause.name}: ${cause.message}` : "nieznany błąd";
  console.error(`Recenzja nieudana: ${reason}${status}`);
  process.exit(1);
}
