import { defineMiddleware } from "astro:middleware";
import { reportAuthError, reportError, routeContext } from "@/lib/report-error";
import { createClient } from "@/lib/supabase";

const PROTECTED_ROUTES = ["/dashboard"];

export const onRequest = defineMiddleware(async (context, next) => {
  context.locals.user = null;

  // Only the user lookup is guarded; next() stays outside so page/route exceptions are not re-reported here.
  try {
    const supabase = createClient(context.request.headers, context.cookies);

    if (supabase) {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();
      if (error) {
        reportAuthError(
          "auth.get_user_failed",
          error,
          routeContext(context, `${context.request.method} ${context.url.pathname}`),
        );
      }
      context.locals.user = user ?? null;
    }
  } catch (err) {
    reportError(
      "auth.middleware_failed",
      err,
      routeContext(context, `${context.request.method} ${context.url.pathname}`),
    );
    throw err;
  }

  if (PROTECTED_ROUTES.some((route) => context.url.pathname.startsWith(route))) {
    if (!context.locals.user) {
      return context.redirect("/auth/signin");
    }
  }

  return next();
});
