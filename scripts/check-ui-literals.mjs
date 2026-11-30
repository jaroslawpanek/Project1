// Guardrail for the design-token contract (context/changes/dashboard-ui-tokens).
// Fails (exit 1) when a cleaned view file contains a hardcoded colour, a palette class or an arbitrary px/rem value.
// Zero dependencies. Run: npm run check:ui
// When a view is cleaned up to tokens and src/components/ui/ components, add it to VIEW_FILES.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const VIEW_FILES = [
  "src/pages/dashboard.astro",
  "src/components/DashboardPanel.astro",
  "src/components/FlashcardGenerator.tsx",
  "src/components/FlashcardGeneratorView.tsx",
];

const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black";
const UTILITIES = "bg|text|border|ring|outline|from|via|to|fill|stroke|shadow|divide";
const LITERAL = new RegExp(
  [
    String.raw`#[0-9a-fA-F]{3,8}\b`,
    String.raw`rgba?\(`,
    String.raw`hsla?\(`,
    String.raw`oklch\(`,
    String.raw`-\[[0-9.]+(px|rem)\]`,
    String.raw`\b(${UTILITIES})-(${PALETTE})\b`,
  ].join("|"),
);

const root = resolve(import.meta.dirname, "..");
const hits = [];

for (const file of VIEW_FILES) {
  const lines = readFileSync(resolve(root, file), "utf8").split(/\r?\n/);
  lines.forEach((line, index) => {
    if (LITERAL.test(line)) hits.push(`${file}:${index + 1}: ${line.trim()}`);
  });
}

if (hits.length > 0) {
  console.error(
    `check:ui — ${hits.length} hardcoded value(s) in cleaned view files. Use tokens (bg-card, text-muted-foreground, border-border, text-destructive…) or src/components/ui/:`,
  );
  for (const hit of hits) console.error(`  ${hit}`);
  process.exit(1);
}

console.log(`check:ui — OK (${VIEW_FILES.length} files, no hardcoded values)`);
