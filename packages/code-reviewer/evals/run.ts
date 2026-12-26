// Uruchamia przypięte promptfoo przez npx, bez telemetrii, sprawdzania aktualizacji i udostępniania wyników.
// Użycie: tsx evals/run.ts <eval|validate|view> [dodatkowe argumenty]
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PROMPTFOO = "promptfoo@0.128.0";

const [command = "eval", ...extra] = process.argv.slice(2);
const args = [command];

if (command === "eval") {
  if (!process.env.OPENROUTER_API_KEY) {
    console.error("Brak OPENROUTER_API_KEY. Skopiuj .env.example do .env i uzupełnij klucz.");
    process.exit(1);
  }
  args.push("-c", "promptfooconfig.yaml", "--no-cache", "--output", "evals/results/latest.json");
}

const npxArgs = ["--yes", PROMPTFOO, ...args, ...extra];

// Na Windows npx to plik .cmd, który wymaga powłoki, a ta rozbiłaby argumenty ze znakami |, ( ) i spacjami.
// Uruchamiamy więc skrypt npx bezpośrednio przez node: cytowaniem dla cmd.exe zajmuje się wtedy npm.
// npm_execpath może wskazywać pnpm, yarn albo bun, które nie mają obok siebie npx-cli.js.
const execDir = process.env.npm_execpath ? dirname(process.env.npm_execpath) : undefined;
const npmDir =
  execDir && existsSync(join(execDir, "npx-cli.js"))
    ? execDir
    : join(dirname(process.execPath), "node_modules", "npm", "bin");
const [file, fileArgs] =
  process.platform === "win32" ? [process.execPath, [join(npmDir, "npx-cli.js"), ...npxArgs]] : ["npx", npxArgs];

const { status, error } = spawnSync(file, fileArgs, {
  cwd: fileURLToPath(new URL("..", import.meta.url)),
  stdio: "inherit",
  env: {
    ...process.env,
    PROMPTFOO_DISABLE_TELEMETRY: "1",
    PROMPTFOO_DISABLE_UPDATE: "1",
    PROMPTFOO_DISABLE_SHARING: "1",
    // Bez tego promptfoo renderuje jako szablon także treść vars.diff i wywraca się np. na style={{ ... }} z JSX.
    PROMPTFOO_DISABLE_JSON_AUTOESCAPE: "1",
  },
});

if (error) console.error(`Nie udało się uruchomić npx: ${error.message}`);
process.exitCode = status ?? 1;
