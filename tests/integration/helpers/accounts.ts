import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { supabaseKey, supabaseUrl } from "./env";
import { createHttpClient, type HttpClient } from "./http";

const PASSWORD = "Integration-Test-Passw0rd!";

export interface Account {
  email: string;
  userId: string;
  /** Cookie-jar HTTP client signed in through POST /api/auth/signin. */
  http: HttpClient;
  /** supabase-js client signed in as this account (Data API, subject to RLS). */
  db: SupabaseClient;
  /** Remember card ids so cleanup() can delete them as the owner. */
  trackCards(...ids: string[]): void;
  /** Delete every tracked card as the owner. */
  cleanup(): Promise<void>;
}

export async function createAccount(label: string): Promise<Account> {
  const email = `it-${Date.now()}-${randomBytes(4).toString("hex")}@example.com`;
  const db = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // Local Supabase has confirmations disabled, so sign-up returns a session immediately.
  const { data, error } = await db.auth.signUp({ email, password: PASSWORD });
  if (error || !data.user) {
    throw new Error(`createAccount(${label}): sign-up failed: ${error?.message ?? "no user returned"}`);
  }
  if (!data.session) {
    throw new Error(`createAccount(${label}): sign-up returned no session; are email confirmations enabled?`);
  }

  const http = createHttpClient();
  const signin = await http.request("/api/auth/signin", { method: "POST", form: { email, password: PASSWORD } });
  if (signin.status !== 302 || signin.location !== "/") {
    throw new Error(`createAccount(${label}): signin failed: ${signin.status} ${signin.location}`);
  }

  const tracked = new Set<string>();
  return {
    email,
    userId: data.user.id,
    http,
    db,
    trackCards(...ids) {
      for (const id of ids) tracked.add(id);
    },
    async cleanup() {
      if (tracked.size === 0) return;
      const { error: deleteError } = await db
        .from("flashcards")
        .delete()
        .in("id", [...tracked]);
      if (deleteError) throw new Error(`cleanup(${label}) failed: ${deleteError.message}`);
      tracked.clear();
    },
  };
}
