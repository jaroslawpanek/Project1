// Proof that the Claude Code hooks in .claude/hooks/ reach the agent: exit 2 + stderr on a broken file,
// silent success otherwise. Runs the real scripts in throwaway git repos; eslint and astro are stubbed
// (slow tools), git and node are real. Run: npm run test:hooks
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

const REPO = path.resolve(import.meta.dirname, "..");
const HOOKS = path.join(REPO, ".claude", "hooks");
const SETTINGS = JSON.parse(fs.readFileSync(path.join(REPO, ".claude", "settings.json"), "utf8"));

const ESLINT_STUB = `
import fs from "node:fs";
fs.writeFileSync("eslint-ran", process.argv.slice(2).join(" "));
let bad = false;
for (const f of process.argv.slice(2).filter((a) => !a.startsWith("--"))) {
  if (fs.existsSync(f) && fs.readFileSync(f, "utf8").includes("BROKEN")) {
    console.log(f + ": error BROKEN marker (no-unused-vars)");
    bad = true;
  }
}
process.exit(bad ? 1 : 0);
`;
const ASTRO_STUB = `import fs from "node:fs";
fs.writeFileSync("astro-ran", "1");
if (fs.existsSync("TYPE_ERROR")) { console.log("src/x.ts(1,1): error TS2322"); process.exit(1); }
`;

const tmpDirs = [];
function sh(cwd, cmd, args) {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `${cmd} ${args.join(" ")}: ${r.stderr}`);
}
function makeRepo({ tooling = true } = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "hooks-test-")));
  tmpDirs.push(dir);
  sh(dir, "git", ["init", "-q"]);
  fs.mkdirSync(path.join(dir, "src"));
  fs.writeFileSync(path.join(dir, "src", "clean.ts"), "export const a = 1;\n");
  fs.writeFileSync(path.join(dir, "README.md"), "# BROKEN but markdown is not linted\n");
  fs.cpSync(HOOKS, path.join(dir, ".claude", "hooks"), { recursive: true });
  if (tooling) {
    fs.mkdirSync(path.join(dir, "node_modules", "eslint", "bin"), { recursive: true });
    fs.mkdirSync(path.join(dir, "node_modules", "astro", "bin"), { recursive: true });
    fs.writeFileSync(path.join(dir, "node_modules", "eslint", "bin", "eslint.js"), ESLINT_STUB);
    fs.writeFileSync(path.join(dir, "node_modules", "astro", "bin", "astro.mjs"), ASTRO_STUB);
  }
  fs.writeFileSync(path.join(dir, ".gitignore"), "node_modules/\neslint-ran\nastro-ran\nTYPE_ERROR\n");
  sh(dir, "git", ["add", "-A"]);
  sh(dir, "git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "init"]);
  return dir;
}
function runHook(dir, script, payload, extra = {}) {
  const input = typeof payload === "string" ? payload : JSON.stringify(payload);
  return spawnSync(process.execPath, [path.join(dir, ".claude", "hooks", script)], {
    cwd: dir,
    input,
    encoding: "utf8",
    env: { ...process.env, ...extra },
  });
}
const edit = (dir, file) => ({ tool_name: "Edit", cwd: dir, session_id: "t1", tool_input: { file_path: file } });

after(() => {
  for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true });
});

describe("lint-edited-file.mjs (per edit)", () => {
  let dir;
  before(() => {
    dir = makeRepo();
  });

  it("broken file: exit 2 and stderr names the file and the problem", () => {
    const f = path.join(dir, "src", "bad.ts");
    fs.writeFileSync(f, "const BROKEN = 1;\n");
    const r = runHook(dir, "lint-edited-file.mjs", edit(dir, f));
    assert.equal(r.status, 2);
    assert.match(r.stderr, /src[\\/]bad\.ts/);
    assert.match(r.stderr, /BROKEN marker/);
  });

  it("clean file: exit 0, silent", () => {
    const r = runHook(dir, "lint-edited-file.mjs", edit(dir, path.join(dir, "src", "clean.ts")));
    assert.equal(r.status, 0);
    assert.equal(r.stderr, "");
  });

  it("uncovered type (README.md) is skipped", () => {
    assert.equal(runHook(dir, "lint-edited-file.mjs", edit(dir, path.join(dir, "README.md"))).status, 0);
  });

  it("file under .claude/ is skipped (eslint ignores it)", () => {
    const f = path.join(dir, ".claude", "hooks", "x.mjs");
    fs.writeFileSync(f, "BROKEN");
    assert.equal(runHook(dir, "lint-edited-file.mjs", edit(dir, f)).status, 0);
  });

  it("nonexistent file passes", () => {
    assert.equal(runHook(dir, "lint-edited-file.mjs", edit(dir, path.join(dir, "src", "nope.ts"))).status, 0);
  });

  for (const [name, payload] of [
    ["empty object", {}],
    ["not json", "not json"],
    ["empty stdin", ""],
    ["tool call without a path", { tool_name: "Edit", tool_input: {} }],
    ["null payload", "null"],
  ]) {
    it(`payload shape: ${name} passes`, () => {
      assert.equal(runHook(dir, "lint-edited-file.mjs", payload).status, 0);
    });
  }

  it("relative path resolves against payload cwd", () => {
    fs.writeFileSync(path.join(dir, "src", "rel.ts"), "BROKEN\n");
    const r = runHook(dir, "lint-edited-file.mjs", { cwd: dir, tool_input: { file_path: "src/rel.ts" } });
    assert.equal(r.status, 2);
  });

  it("file of another repository is skipped", () => {
    const other = makeRepo();
    const f = path.join(other, "src", "bad.ts");
    fs.writeFileSync(f, "BROKEN\n");
    assert.equal(runHook(dir, "lint-edited-file.mjs", edit(dir, f)).status, 0);
  });

  it("missing linter is a visible failure, not a silent pass", () => {
    const bare = makeRepo({ tooling: false });
    const f = path.join(bare, "src", "clean.ts");
    const r = runHook(bare, "lint-edited-file.mjs", edit(bare, f));
    assert.equal(r.status, 2);
    assert.match(r.stderr, /eslint is not installed/);
  });
});

describe("end-of-turn.mjs (Stop)", () => {
  it("edit that bypassed the per-edit hook (written straight to disk) blocks and names the file", () => {
    const dir = makeRepo();
    fs.writeFileSync(path.join(dir, "src", "sneaky.ts"), "BROKEN\n"); // e.g. cat > file <<EOF
    const r = runHook(dir, "end-of-turn.mjs", { cwd: dir, session_id: "s1", stop_hook_active: false });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /sneaky\.ts/);
  });

  it("retry flag set: passes even though the error is still there", () => {
    const dir = makeRepo();
    fs.writeFileSync(path.join(dir, "src", "sneaky.ts"), "BROKEN\n");
    assert.equal(runHook(dir, "end-of-turn.mjs", { cwd: dir, session_id: "s2", stop_hook_active: true }).status, 0);
    assert.equal(runHook(dir, "end-of-turn.mjs", { cwd: dir, session_id: "s2", loop_count: 1 }).status, 0);
  });

  it("no changed files: passes and runs no check", () => {
    const dir = makeRepo();
    const r = runHook(dir, "end-of-turn.mjs", { cwd: dir, session_id: "s3" });
    assert.equal(r.status, 0);
    assert.equal(fs.existsSync(path.join(dir, "eslint-ran")), false);
    assert.equal(fs.existsSync(path.join(dir, "astro-ran")), false);
  });

  it("changed clean file: passes", () => {
    const dir = makeRepo();
    fs.appendFileSync(path.join(dir, "src", "clean.ts"), "export const b = 2;\n");
    assert.equal(runHook(dir, "end-of-turn.mjs", { cwd: dir, session_id: "s4" }).status, 0);
    assert.equal(fs.existsSync(path.join(dir, "astro-ran")), true);
  });

  it("type error from astro check blocks", () => {
    const dir = makeRepo();
    fs.appendFileSync(path.join(dir, "src", "clean.ts"), "export const b = 2;\n");
    fs.writeFileSync(path.join(dir, "TYPE_ERROR"), "1");
    const r = runHook(dir, "end-of-turn.mjs", { cwd: dir, session_id: "s5" });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /astro check fails/);
  });

  for (const [name, payload] of [
    ["empty object", {}],
    ["not json", "not json"],
  ]) {
    it(`payload shape: ${name} does not crash`, () => {
      const dir = makeRepo();
      assert.equal(runHook(dir, "end-of-turn.mjs", payload).status, 0);
    });
  }

  it("missing tooling is a visible failure when files changed", () => {
    const bare = makeRepo({ tooling: false });
    fs.appendFileSync(path.join(bare, "src", "clean.ts"), "export const b = 2;\n");
    const r = runHook(bare, "end-of-turn.mjs", { cwd: bare, session_id: "s6" });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /Tooling missing/);
  });

  it("sweeps a sibling checkout registered by the per-edit hook", () => {
    const session = makeRepo();
    const sibling = makeRepo();
    fs.writeFileSync(path.join(sibling, "src", "bad.ts"), "BROKEN\n");
    // Same registry the per-edit hook writes for this session id.
    const reg = path.join(os.tmpdir(), "claude-hooks", "reg-test.roots");
    fs.mkdirSync(path.dirname(reg), { recursive: true });
    fs.writeFileSync(reg, `${sibling}\n`);
    try {
      const r = runHook(session, "end-of-turn.mjs", { cwd: session, session_id: "reg-test" });
      assert.equal(r.status, 2);
      assert.match(r.stderr, /bad\.ts/);
    } finally {
      fs.rmSync(reg, { force: true });
    }
  });
});

describe("settings.json commands", () => {
  const commands = [
    ...SETTINGS.hooks.PostToolUse.flatMap((g) => g.hooks),
    ...SETTINGS.hooks.Stop.flatMap((g) => g.hooks),
  ];

  it("every hook has a sane timeout in seconds", () => {
    for (const h of commands) assert.ok(h.timeout >= 10 && h.timeout <= 600, `timeout ${h.timeout}`);
  });

  it("commands reach an executable script from a checkout even when CLAUDE_PROJECT_DIR is stale", () => {
    const dir = makeRepo();
    const f = path.join(dir, "src", "bad.ts");
    fs.writeFileSync(f, "BROKEN\n");
    const perEdit = commands.find((h) => h.command.includes("lint-edited-file.mjs"));
    const r = spawnSync("bash", ["-c", perEdit.command], {
      cwd: dir,
      input: JSON.stringify(edit(dir, f)),
      encoding: "utf8",
      env: { ...process.env, CLAUDE_PROJECT_DIR: path.join(os.tmpdir(), "does-not-exist") },
    });
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /bad\.ts/);
  });
});
