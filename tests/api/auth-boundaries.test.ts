import { afterLogin } from "@/lib/auth/redirect";
import { afterEach, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { decodeJwt } from "jose";
import { withHandler } from "@/lib/api/with-handler";
import { getTrustedClientIp } from "@/lib/api/rate-limit";
import { setAuthCookies } from "@/lib/auth/cookies";
import { signAccessToken, signRefreshToken } from "@/lib/auth/jwt";
import { logger } from "@/lib/logger";
import { GET as google } from "@/app/api/auth/google/callback/route";
import { GET as microsoft } from "@/app/api/auth/microsoft/callback/route";
import { env } from "@/lib/env";

vi.mock("@/lib/db", () => ({ connectDB: vi.fn() }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("uses configured JWT lifetimes for cookies", async () => {
  const payload = {
    userId: "660c2b5f7e6f8a001a1b2c3d",
    email: "test@example.invalid",
  };
  const response = NextResponse.json({});
  setAuthCookies(
    response,
    await signAccessToken(payload),
    await signRefreshToken(payload),
  );
  for (const cookie of response.cookies.getAll()) {
    const { iat, exp } = decodeJwt(cookie.value);
    expect(cookie.maxAge).toBeLessThanOrEqual(exp! - iat!);
    expect(cookie.maxAge).toBeGreaterThanOrEqual(exp! - iat! - 1);
  }
});
it("keeps reset tokens and unexpected errors out of production responses and logs", async () => {
  vi.stubEnv("NODE_ENV", "production");
  const spy = vi.spyOn(logger, "error").mockImplementation(() => {});
  const handler = withHandler(async () => {
    throw Error("internal-marker");
  });
  const r = await handler(
    new NextRequest(env.APP_URL + "/api/auth/reset-password/private-marker"),
    undefined,
  );
  expect(r.status).toBe(500);
  expect(await r.text()).not.toMatch(/internal-marker|private-marker/);
  expect(JSON.stringify(spy.mock.calls)).not.toMatch(
    /internal-marker|private-marker/,
  );
});
it("rejects foreign browser writes before invoking the handler", async () => {
  const handler = vi.fn(async () => NextResponse.json({}));
  const post = withHandler(handler);
  for (const origin of [
    "https://other.invalid",
    "null",
    new URL(env.APP_URL).origin,
  ]) {
    const response = await post(
      new NextRequest(env.APP_URL + "/api/auth/login", {
        method: "POST",
        headers: { origin },
      }),
      undefined,
    );
    expect(response.status).toBe(
      origin === new URL(env.APP_URL).origin ? 200 : 403,
    );
  }
  expect(handler).toHaveBeenCalledTimes(1);
});
it("ignores untrusted client IP headers and respects an explicitly trusted last hop", () => {
  const req = new Request(env.APP_URL, {
    headers: {
      "x-real-ip": "192.0.2.1",
      "x-forwarded-for": "192.0.2.2, 192.0.2.3",
    },
  });
  vi.stubEnv("TRUSTED_PROXY_HOPS", "0");
  expect(getTrustedClientIp(req)).toBe("127.0.0.1");
  vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
  expect(getTrustedClientIp(req)).toBe("192.0.2.3");
});
it.each([
  ["google", google, "google_oauth_state"],
  ["microsoft", microsoft, "ms_oauth_state"],
] as const)(
  "rejects mismatched %s state and does not reflect provider errors",
  async (_, callback, key) => {
    for (const state of ["wrong", "expected"]) {
      const req = new NextRequest(
        env.APP_URL + "/api/auth/callback?error=private-marker&state=" + state,
        { headers: { cookie: key + "=expected; ms_code_verifier=fixture" } },
      );
      const r = await callback(req);
      expect(new URL(r.headers.get("location")!).pathname).toBe("/login");
      expect(r.headers.get("location")).not.toContain("private-marker");
      expect(r.cookies.get(key)?.value).toBe("");
    }
  },
);
it("rejects a Microsoft exchange without a verifiable identity token before requesting profile data", async () => {
  const previous = env.MICROSOFT_CLIENT_ID;
  env.MICROSOFT_CLIENT_ID = "fixture";
  const provider = vi
    .fn()
    .mockResolvedValue(Response.json({ access_token: "placeholder" }));
  vi.stubGlobal("fetch", provider);
  try {
    const r = await microsoft(
      new NextRequest(
        env.APP_URL +
          "/api/auth/microsoft/callback?code=fixture&state=expected",
        {
          headers: {
            cookie: "ms_oauth_state=expected; ms_code_verifier=fixture",
          },
        },
      ),
    );
    expect(new URL(r.headers.get("location")!).pathname).toBe("/login");
    expect(provider).toHaveBeenCalledTimes(1);
  } finally {
    env.MICROSOFT_CLIENT_ID = previous;
    vi.unstubAllGlobals();
  }
});
it("keeps normalized navigation targets local", () => {
  expect(afterLogin(true, "/journal/..//outside.invalid")).toBe("/dashboard");
});
it("rejects cross-site subresource refresh even on GET", async () => {
  const handler = vi.fn(async () => NextResponse.json({}));
  const response = await withHandler(handler)(
    new NextRequest(env.APP_URL + "/api/auth/refresh", {
      headers: { "sec-fetch-site": "cross-site", "sec-fetch-mode": "no-cors" },
    }),
    undefined,
  );
  expect(response.status).toBe(403);
  expect(handler).not.toHaveBeenCalled();
});
