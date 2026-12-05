import { defineMiddleware } from "astro:middleware";
import { reportAuthErrorThrottled, reportError, routeContext } from "@/lib/report-error";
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
        // Throttled: during an auth outage every request would otherwise write a line.
        reportAuthErrorThrottled(
          "auth.get_user_failed",
          error,
          routeContext(context, `middleware ${context.request.method}`),
        );
      }
      context.locals.user = user ?? null;
    }
  } catch (err) {
    reportError("auth.middleware_failed", err, routeContext(context, `middleware ${context.request.method}`));
    throw err;
  }

  if (PROTECTED_ROUTES.some((route) => context.url.pathname.startsWith(route))) {
    if (!context.locals.user) {
      return context.redirect("/auth/signin");
    }
  }

  return next();
});
