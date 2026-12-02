// PostToolUse (Write|Edit): lint only the file the agent just edited, in its own checkout.
// Exit 2 + stderr is the only combination Claude Code shows to the agent.
import fs from "node:fs";
import path from "node:path";
import { bin, fail, isLintable, readPayload, registryFile, runNode, sameRepo, toplevel } from "./lib.mjs";

const payload = readPayload();
const input = payload.tool_input ?? {};
let file = input.file_path ?? input.notebook_path ?? "";
if (typeof file !== "string" || file === "") process.exit(0); // nothing to check
const cwd = typeof payload.cwd === "string" && payload.cwd !== "" ? payload.cwd : process.cwd();
if (!path.isAbsolute(file)) file = path.resolve(cwd, file);
if (!fs.existsSync(file)) process.exit(0);

// Checkout of the edited file, not $CLAUDE_PROJECT_DIR; other repositories are skipped.
const root = toplevel(path.dirname(file));
if (root === null || !sameRepo(root, cwd)) process.exit(0);

const rel = path.relative(root, file);
if (!isLintable(rel)) process.exit(0);

// Register the checkout so the Stop hook sweeps it too.
const reg = registryFile(payload.session_id);
if (reg) {
  try {
    fs.mkdirSync(path.dirname(reg), { recursive: true });
    fs.appendFileSync(reg, `${root}\n`);
  } catch {
    // registry is best effort; the Stop hook still sweeps the session cwd
  }
}

const eslint = bin(root, path.join("eslint", "bin", "eslint.js"));
if (eslint === null)
  fail(`Hook lint-edited-file.mjs: eslint is not installed in ${root} (run npm ci). Nothing was checked.`);

const r = runNode(root, [eslint, "--quiet", rel]);
if (!r.ok) fail(`ESLint reported errors in ${rel}:\n${r.output}`);
process.exit(0);
