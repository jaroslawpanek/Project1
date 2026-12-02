// Shared helpers for the Claude Code hooks in this directory (Node: this repo has no jq on Windows).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const LINT_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".astro"]);

/** Plain output: hook output is read by a model, not a terminal. */
export const PLAIN_ENV = { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" };

export function readPayload() {
  let raw = "";
  try {
    raw = fs.readFileSync(0, "utf8");
  } catch {
    return {};
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed !== null && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function git(cwd, args) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", env: PLAIN_ENV });
  return r.status === 0 ? r.stdout.trim() : null;
}

export function toplevel(dir) {
  return git(dir, ["rev-parse", "--show-toplevel"]);
}

export function commonDir(dir) {
  const v = git(dir, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  return v === null ? null : path.resolve(v);
}

export function sameRepo(a, b) {
  const ca = commonDir(a);
  const cb = commonDir(b);
  return ca !== null && ca === cb;
}

/** Runs a node script (a package bin) in `cwd`; returns { ok, output }. */
export function runNode(cwd, args) {
  const r = spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    env: PLAIN_ENV,
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 32 * 1024 * 1024,
  });
  const output = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim();
  return { ok: r.status === 0 && !r.error, output: r.error ? `${r.error.message}\n${output}` : output };
}

/** Absolute path to a package bin, or null when the package is not installed in `root`. */
export function bin(root, rel) {
  const p = path.join(root, "node_modules", rel);
  return fs.existsSync(p) ? p : null;
}

export function registryFile(sessionId) {
  const sid = String(sessionId ?? "").replace(/[^A-Za-z0-9_-]/g, "");
  return sid ? path.join(os.tmpdir(), "claude-hooks", `${sid}.roots`) : null;
}

export function isLintable(relPath) {
  const norm = relPath.replaceAll("\\", "/");
  // .claude/** is ignored by eslint.config.js (tooling, not app code).
  if (norm.startsWith(".claude/")) return false;
  return LINT_EXT.has(path.extname(norm));
}

/** Failure signal for Claude Code: exit 2 + stderr is the only channel the agent reads. */
export function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(2);
}
