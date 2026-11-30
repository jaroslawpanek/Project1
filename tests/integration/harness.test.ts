import { afterAll, describe, expect, it } from "vitest";
import { createAccount, type Account } from "./helpers/accounts";
import { createHttpClient } from "./helpers/http";

describe("harness", () => {
  let account: Account | undefined;

  afterAll(async () => {
    await account?.cleanup();
  });

  it("redirects an anonymous GET /dashboard to sign-in", async () => {
    const res = await createHttpClient().request("/dashboard");
    expect(res.status).toBe(302);
    expect(res.location.startsWith("/auth/signin")).toBe(true);
  });

  it("creates an account whose http client is signed in", async () => {
    account = await createAccount("harness");
    expect(account.userId).toBeTruthy();
    const res = await account.http.request("/dashboard");
    expect(res.status).toBe(200);
  });
});
