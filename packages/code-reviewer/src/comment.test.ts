// Testy komentarza do PR-a: tabela ocen i unieszkodliwianie tekstu modelu.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { renderComment } from "./comment.ts";
import type { Review } from "./review-schema.ts";

const REVIEW: Review = {
  implementationCorrectness: 1,
  idiomaticity: 2,
  complexity: 3,
  testRiskCoverage: 4,
  documentation: 5,
  securitySafety: 6,
  verdict: "fail",
  summary: "Do poprawy.",
};

const render = (summary: string) => renderComment({ ...REVIEW, summary });

test("komentarz ma werdykt, sześć ocen i podsumowanie", () => {
  const comment = renderComment(REVIEW);

  assert.match(comment, /^## Recenzja AI: ❌ fail\n/);
  assert.deepEqual(
    comment.split("\n").filter((line) => /^\| .* \| \d+ \|$/.test(line)),
    [
      "| Poprawność implementacji | 1 |",
      "| Idiomatyczność | 2 |",
      "| Złożoność | 3 |",
      "| Pokrycie testami względem ryzyka | 4 |",
      "| Dokumentacja | 5 |",
      "| Bezpieczeństwo | 6 |",
    ],
  );
  assert.ok(comment.endsWith("\n\nDo poprawy."));
  assert.match(renderComment({ ...REVIEW, verdict: "pass" }), /^## Recenzja AI: ✅ pass\n/);
});

test("wzmianki, także zespołów i w kodzie, są rozbite", () => {
  const comment = render("@jan, @org/team, (@x), \\@y i `@types/node`");

  assert.doesNotMatch(comment, /@(?!\u200B)/);
});

test("obrazy Markdown nie są osadzane", () => {
  for (const summary of [
    "![a](https://evil.test/x.png)",
    "![a][ref]\n\n[ref]: https://evil.test/x.png",
    "![ref]\n\n[ref]: https://evil.test/x.png",
    "!![a](https://evil.test/x.png)",
    "[![a](https://evil.test/x.png)](https://evil.test)",
  ]) {
    assert.ok(!render(summary).includes("!["), summary);
  }
});

test("surowy HTML, komentarze i autolinki są rozbite", () => {
  for (const summary of [
    '<img src="https://evil.test/x.png">',
    "<<img src=x>",
    "<img\nsrc=x",
    "</details>",
    "<!-- ukryte",
    "<https://evil.test>",
  ]) {
    assert.doesNotMatch(render(summary), /<(?!\u200B)/, summary);
  }
});

test("encje nie odtwarzają wzmianek ani znaczników", () => {
  const comment = render("&#64;jan &#x40;jan &commat;jan &lt;img a && b");

  assert.doesNotMatch(comment, /&(#\w+|\w+);/);
  assert.ok(comment.includes("a && b"));
});

test("linki i odwołania do issue nie są aktywne", () => {
  const comment = render(
    "[a](https://evil.test) [b](//evil.test) [c][r]\n\n[r]: //evil.test\nhttp://evil.test WWW.evil.test #1 o/r#2 GH-3",
  );
  const summary = comment.slice(comment.indexOf("[a]"));

  assert.doesNotMatch(summary, /\]\(|\]:|:\/\/|www\.(?!\u200B)|#\d|GH-\d/i);
});

test("uruchomienie z pliku wypisuje komentarz", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "comment-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "review.json");
  writeFileSync(path, JSON.stringify(REVIEW));

  const script = fileURLToPath(new URL("./comment.ts", import.meta.url));
  const output = execFileSync(process.execPath, [script, path], { encoding: "utf8" });

  assert.equal(output, `${renderComment(REVIEW)}\n`);
});

test("wieloliniowe podsumowanie zachowuje układ", () => {
  const summary = "Pierwszy akapit.\n\n- punkt pierwszy\n- punkt drugi\n\n```ts\nconst a = 1;\n```";

  assert.ok(render(summary).endsWith(`\n\n${summary}`));
});
