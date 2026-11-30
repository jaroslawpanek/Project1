import { baseUrl } from "./env";

export interface RequestOptions {
  method?: string;
  form?: Record<string, string>;
  json?: unknown;
  /** Origin header; defaults to BASE_URL. Override to simulate a foreign origin. */
  origin?: string;
}

export interface HttpResponse {
  status: number;
  location: string;
  body: string;
}

export interface HttpClient {
  request(path: string, opts?: RequestOptions): Promise<HttpResponse>;
}

/** Fetch client with its own cookie jar (replays all Set-Cookie values, like scripts/smoke.mjs). */
export function createHttpClient(): HttpClient {
  const jar = new Map<string, string>();

  function storeCookies(response: Response): void {
    for (const raw of response.headers.getSetCookie()) {
      const [pair, ...attrs] = raw.split(";");
      const [name, ...rest] = pair.split("=");
      const expired = attrs.some((a) => /max-age=0/i.test(a.trim()));
      if (expired) jar.delete(name.trim());
      else jar.set(name.trim(), rest.join("="));
    }
  }

  return {
    async request(path, { method = "GET", form, json, origin = baseUrl } = {}) {
      let body: string | undefined;
      let contentType: string | undefined;
      if (json !== undefined) {
        body = JSON.stringify(json);
        contentType = "application/json";
      } else if (form) {
        body = new URLSearchParams(form).toString();
        contentType = "application/x-www-form-urlencoded";
      }
      const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
      const response = await fetch(baseUrl + path, {
        method,
        redirect: "manual",
        headers: {
          Cookie: cookie,
          Origin: origin,
          ...(contentType ? { "Content-Type": contentType } : {}),
        },
        body,
      });
      storeCookies(response);
      return { status: response.status, location: response.headers.get("location") ?? "", body: await response.text() };
    },
  };
}
