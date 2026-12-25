// Komentarz do PR-a z werdyktu recenzenta. Uruchomienie: node src/comment.ts <review.json>
// Bez zależności z npm: w CI działa na samym Node.
import { readFile } from "node:fs/promises";
import type { Review } from "./review-schema.ts";

const CRITERIA = [
  ["implementationCorrectness", "Poprawność implementacji"],
  ["idiomaticity", "Idiomatyczność"],
  ["complexity", "Złożoność"],
  ["testRiskCoverage", "Pokrycie testami względem ryzyka"],
  ["documentation", "Dokumentacja"],
  ["securitySafety", "Bezpieczeństwo"],
] as const;

const ZWSP = "\u200B";

// Tekst modelu jest niezaufany. Niewidoczny znak rozbija składnię także w blokach kodu,
// gdzie encje HTML byłyby widoczne dosłownie.
function sanitize(markdown: string) {
  return (
    markdown
      // Encje (np. &#64; = @) omijałyby pozostałe reguły.
      .replace(/&(?=(#\d+|#[xX][\da-fA-F]+|[a-zA-Z][a-zA-Z\d]*);)/g, `&${ZWSP}`)
      // Surowy HTML, komentarze <!-- i autolinki.
      .replaceAll("<", `<${ZWSP}`)
      // Obrazy, także referencyjne: zostaje zwykły link.
      .replaceAll("![", `!${ZWSP}[`)
      // Wzmianki o osobach i zespołach.
      .replaceAll("@", `@${ZWSP}`)
      // Linki: inline i referencyjne (także bez protokołu), gołe adresy i www.
      .replaceAll("](", `]${ZWSP}(`)
      .replaceAll("]:", `]${ZWSP}:`)
      .replaceAll("://", `:${ZWSP}//`)
      .replace(/www\./gi, `$&${ZWSP}`)
      // Odwołania #1, owner/repo#1 i GH-1.
      .replace(/#(?=\d)|\bGH-(?=\d)/gi, `$&${ZWSP}`)
  );
}

export function renderComment(review: Review) {
  return [
    `## Recenzja AI: ${review.verdict === "pass" ? "✅ pass" : "❌ fail"}`,
    "",
    "| Kryterium | Ocena (1-10) |",
    "| --- | --- |",
    ...CRITERIA.map(([key, label]) => `| ${label} | ${review[key]} |`),
    "",
    // Na końcu: niedomknięty blok kodu w summary nie zepsuje reszty komentarza.
    sanitize(review.summary),
  ].join("\n");
}

if (import.meta.main) {
  const [path] = process.argv.slice(2);
  if (!path) {
    console.error("Użycie: node src/comment.ts <review.json>");
    process.exit(1);
  }
  console.log(renderComment(JSON.parse(await readFile(path, "utf8")) as Review));
}
