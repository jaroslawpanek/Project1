import { baseUrl, supabaseKey, supabaseUrl } from "./helpers/env";

async function probe(name: string, url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Integration tests: ${name} is unreachable at ${url} (${reason}). ` +
        `Start the local stack first: local Supabase (npx supabase start) and the app server on ${baseUrl}.`,
      { cause: error },
    );
  }
}

export async function setup(): Promise<void> {
  const app = await probe("BASE_URL", `${baseUrl}/`, { redirect: "manual" });
  if (app.status !== 200) {
    throw new Error(
      `Integration tests: BASE_URL ${baseUrl}/ returned ${app.status}, expected 200. Is the app server running?`,
    );
  }
  const auth = await probe("SUPABASE_URL", `${supabaseUrl}/auth/v1/health`, { headers: { apikey: supabaseKey } });
  if (!auth.ok) {
    throw new Error(
      `Integration tests: SUPABASE_URL ${supabaseUrl} auth health returned ${auth.status}. Is local Supabase running?`,
    );
  }
}
