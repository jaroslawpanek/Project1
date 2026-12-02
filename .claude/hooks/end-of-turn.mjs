// Stop: sweep everything this turn changed before the agent finishes; one retry.
// Lint on changed files, test:scheduler, then `astro check` (the CI typecheck gate).
// Integration tests (tests/integration) need a live local Supabase stack: they stay in CI.
import fs from "node:fs";
import path from "node:path";
import { bin, fail, git, isLintable, readPayload, registryFile, runNode, toplevel } from "./lib.mjs";

const payload = readPayload();

// Already sent back once by this hook: let the agent finish; the commit gate catches the rest.
// (loop_count covers Cursor, which imports hooks from .claude/settings.json.)
const loops = Number(payload.loop_count ?? 0);
if (payload.stop_hook_active === true || (Number.isFinite(loops) && loops !== 0)) process.exit(0);

const cwd = typeof payload.cwd === "string" && payload.cwd !== "" ? payload.cwd : process.cwd();
const roots = new Set();
const top = toplevel(cwd);
if (top) roots.add(path.resolve(top));
const reg = registryFile(payload.session_id);
if (reg && fs.existsSync(reg)) {
  for (const line of fs.readFileSync(reg, "utf8").split("\n")) {
    const r = line.trim();
    if (r && fs.existsSync(r)) roots.add(path.resolve(r));
  }
}
if (roots.size === 0) {
  process.stdout.write(
    `${JSON.stringify({ systemMessage: `end-of-turn.mjs: no git checkout at ${cwd}, nothing checked.` })}\n`,
  );
  process.exit(0);
}

let report = "";
for (const root of roots) {
  const changed = new Set(
    [git(root, ["diff", "--name-only", "HEAD"]), git(root, ["ls-files", "-o", "--exclude-standard"])]
      .filter(Boolean)
      .flatMap((s) => s.split("\n"))
      .map((s) => s.trim())
      .filter(Boolean),
  );
  if (changed.size === 0) continue; // Q&A turn: nothing to check here

  // Also catches files rewritten through a shell command, which never reach the per-edit hook.
  const files = [...changed].filter((f) => isLintable(f) && fs.existsSync(path.join(root, f)));

  const eslint = bin(root, path.join("eslint", "bin", "eslint.js"));
  const astro = bin(root, path.join("astro", "bin", "astro.mjs"));
  if (eslint === null || astro === null) {
    report += `\nTooling missing in ${root} (eslint/astro not installed, run npm ci). Nothing was checked.\n`;
    continue;
  }

  if (files.length > 0) {
    const r = runNode(root, [eslint, "--quiet", ...files]);
    if (!r.ok) report += `\nESLint errors in changed files (${root}):\n${r.output}\n`;
  }

  const sched = path.join(root, "scripts", "test-scheduler.mjs");
  if (fs.existsSync(sched)) {
    const r = runNode(root, [sched]);
    if (!r.ok) report += `\ntest:scheduler fails (${root}):\n${r.output}\n`;
  }

  // `astro check` syncs generated types itself and is the same gate CI runs.
  const r = runNode(root, [astro, "check"]);
  if (!r.ok) report += `\nastro check fails (${root}):\n${r.output}\n`;
}

if (report) fail(`Fix these before you finish:${report}`);
// Green: start the next turn with an empty registry.
if (reg) {
  try {
    fs.writeFileSync(reg, "");
  } catch {
    // best effort
  }
}
process.exit(0);
