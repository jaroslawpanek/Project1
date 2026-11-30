import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

function readDevVars(): Record<string, string> {
  const file = resolve(process.cwd(), ".dev.vars");
  if (!existsSync(file)) return {};
  const vars: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match) continue;
    const [, key, raw] = match;
    vars[key] = raw.replace(/^(["'])(.*)\1$/, "$2");
  }
  return vars;
}

function resolveVar(name: string, devVars: Partial<Record<string, string>>): string | undefined {
  const value = process.env[name] ?? devVars[name];
  return value === undefined || value === "" ? undefined : value;
}

function assertLocal(name: string, value: string): void {
  let hostname: string;
  try {
    hostname = new URL(value).hostname;
  } catch {
    throw new Error(`Guard: ${name}="${value}" is not a valid URL.`);
  }
  if (!LOCAL_HOSTS.includes(hostname)) {
    throw new Error(
      `Guard: refusing to run integration tests against non-local ${name} host "${hostname}". ` +
        `The suite creates accounts and data and only runs against localhost, 127.0.0.1 or [::1].`,
    );
  }
}

function loadEnv(): { supabaseUrl: string; supabaseKey: string; baseUrl: string } {
  const devVars = readDevVars();
  const supabaseUrl = resolveVar("SUPABASE_URL", devVars);
  const supabaseKey = resolveVar("SUPABASE_KEY", devVars);
  // Vite/Vitest sets BASE_URL="/" (its public base path) inside test workers, so only an absolute URL counts as ours.
  const rawBase = resolveVar("BASE_URL", devVars);
  const baseUrl = (rawBase && /^https?:\/\//i.test(rawBase) ? rawBase : "http://localhost:4321").replace(/\/+$/, "");
  if (!supabaseUrl || !supabaseKey) {
    throw new Error("SUPABASE_URL and SUPABASE_KEY must be set in the environment or in .dev.vars.");
  }
  assertLocal("SUPABASE_URL", supabaseUrl);
  assertLocal("BASE_URL", baseUrl);
  return { supabaseUrl: supabaseUrl.replace(/\/+$/, ""), supabaseKey, baseUrl };
}

export const { supabaseUrl, supabaseKey, baseUrl } = loadEnv();
