import type { APIRoute } from "astro";
import { reportAuthError, routeContext } from "@/lib/report-error";
import { createClient } from "@/lib/supabase";

export const POST: APIRoute = async (context) => {
  // A malformed body is an expected client fault: answer 400 without writing an error line.
  let form: FormData;
  try {
    form = await context.request.formData();
  } catch {
    return new Response("Nieprawidłowe dane formularza", { status: 400 });
  }
  const email = form.get("email") as string;
  const password = form.get("password") as string;

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(`/auth/signin?error=${encodeURIComponent("Supabase is not configured")}`);
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    reportAuthError("auth.signin_failed", error, routeContext(context, "POST /api/auth/signin"));
    return context.redirect(`/auth/signin?error=${encodeURIComponent(error.message)}`);
  }

  return context.redirect("/");
};
