import { createHash } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { SignJWT } from "jose";
import { connectDB } from "@/lib/db";
import { env } from "@/lib/env";
import { User } from "@/models/user";
import { GET as me } from "@/app/api/auth/me/route";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { POST as refresh, GET as restore } from "@/app/api/auth/refresh/route";
import { POST as reset } from "@/app/api/auth/reset-password/[token]/route";
import { POST as change } from "@/app/api/auth/change-password/route";
import { oauthUser } from "@/lib/auth/oauth";
import { withAuth } from "@/lib/api/with-auth";
import { getRedisClient } from "@/lib/redis/client";

const email = crypto.randomUUID() + "@example.invalid";
const testIP = "2001:db8::" + email.slice(0, 4);
const password = "TestOnly1!";
let userId: string;
function req(path: string, cookie = "", body?: unknown, method = "POST") {
  return new NextRequest(new URL("/api/auth/" + path, env.APP_URL), {
    method,
    headers: {
      cookie,
      "x-forwarded-for": testIP,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}
const incoming = (token: string) => "refreshToken=" + token;
const access = (token: string) => "accessToken=" + token;
const rotate = (token: string) =>
  refresh(req("refresh", incoming(token)), undefined);
async function signIn() {
  const res = await login(req("login", "", { email, password }), undefined);
  expect(res.status).toBe(200);
  return (await res.json()).data as {
    accessToken: string;
    refreshToken: string;
  };
}
async function expired(secret: string) {
  return new SignJWT({ userId, email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(1)
    .setExpirationTime(2)
    .sign(new TextEncoder().encode(secret));
}
beforeAll(async () => {
  vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
  await connectDB();
  const user = await User.create({
    email,
    password,
    fullName: "Session Fixture",
    isVerified: true,
  });
  userId = String(user._id);
});
afterAll(async () => {
  await User.deleteOne({ email });
  vi.unstubAllEnvs();
  await getRedisClient().del(
    "rate-limit:auth:login:email:" +
      createHash("sha256").update(email).digest("hex"),
    "rate-limit:auth:login:ip:" + testIP,
  );
});

it("rejects wrong credentials and malformed login data", async () => {
  expect(
    (await login(req("login", "", { email, password: "wrong" }), undefined))
      .status,
  ).toBe(400);
  expect(
    (await login(req("login", "", { email, password: [] }), undefined)).status,
  ).toBe(400);
});
it("migrates legacy cookies once across concurrent POST, navigation and me", async () => {
  const legacy = await new SignJWT({ userId, email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setJti(crypto.randomUUID())
    .setExpirationTime("7d")
    .sign(new TextEncoder().encode(env.REFRESH_TOKEN_SECRET));
  await User.updateOne({ _id: userId }, { refreshToken: legacy });
  const results = await Promise.all([
    rotate(legacy),
    rotate(legacy),
    restore(req("refresh", incoming(legacy), undefined, "GET"), undefined),
    me(req("me", incoming(legacy), undefined, "GET"), undefined),
  ]);
  expect(results.map((r) => r.status)).toEqual([200, 200, 307, 200]);
  const values = results.map(
    (r) => r.headers.get("set-cookie")?.match(/refreshToken=([^;]+)/)?.[1],
  );
  expect(values.every(Boolean)).toBe(true);
  expect(new Set(values).size).toBe(1);
  expect(values[0]).not.toBe(legacy);
  expect((await rotate(values[0]!)).status).toBe(200);
});
it("honors an existing legacy grace pair and invalidates both plaintext fields", async () => {
  const user = await User.findById(userId).orFail();
  const previous = await user.generateRefreshToken(),
    current = await user.generateRefreshToken();
  await User.updateOne(
    { _id: userId },
    {
      refreshToken: current,
      previousRefreshToken: previous,
      previousRefreshTokenExpiry: new Date(Date.now() + 25000),
    },
  );
  const results = await Promise.all([rotate(previous), rotate(current)]);
  expect(results.map((r) => r.status)).toEqual([200, 200]);
  const tokens = await Promise.all(
    results.map(async (r) => (await r.json()).data.refreshToken),
  );
  expect(new Set(tokens).size).toBe(1);
  const stored = await User.collection.findOne({ email });
  expect(stored?.refreshToken).toBeUndefined();
  expect(stored?.previousRefreshToken).toBeUndefined();
});

it("stores no raw refresh JWT and never includes session records in the public user", async () => {
  const tokens = await signIn();
  const raw = await User.collection.findOne({ email });
  expect(JSON.stringify(raw).includes(tokens.refreshToken)).toBe(false);
  const res = await me(
    req("me", access(tokens.accessToken), undefined, "GET"),
    undefined,
  );
  const data = (await res.json()).data;
  expect(data.user.email).toBe(email);
  expect(data.user).not.toHaveProperty("sessions");
  expect(res.headers.get("cache-control")).toContain("no-store");
});
it("issues one successor across parallel requests and supports a grace retry", async () => {
  const tokens = await signIn();
  const responses = await Promise.all(
    Array.from({ length: 8 }, () => rotate(tokens.refreshToken)),
  );
  const successors = await Promise.all(
    responses.map(async (r) => {
      expect(r.status).toBe(200);
      return (await r.json()).data.refreshToken;
    }),
  );
  expect(new Set(successors).size).toBe(1);
  expect(
    (await (await rotate(tokens.refreshToken)).json()).data.refreshToken,
  ).toBe(successors[0]);
});
it("revokes only the logged-out device and rejects its outstanding access token", async () => {
  const a = await signIn(),
    b = await signIn();
  expect((await rotate(a.refreshToken)).status).toBe(200);
  const out = await logout(req("logout", access(a.accessToken)), undefined);
  expect(out.status).toBe(200);
  const guarded = withAuth(async () => new Response("ok"));
  await expect(
    guarded(req("me", access(a.accessToken)), undefined),
  ).rejects.toMatchObject({ statusCode: 401 });
  const guest = await me(
    req("me", access(a.accessToken), undefined, "GET"),
    undefined,
  );
  expect((await guest.json()).data.user).toBeNull();
  expect(guest.headers.get("set-cookie")).toContain("accessToken=;");
  expect(
    (await guarded(req("me", access(b.accessToken)), undefined)).status,
  ).toBe(200);
  expect((await rotate(b.refreshToken)).status).toBe(200);
});
it("revokes through refresh even if the access JWT expired", async () => {
  const a = await signIn();
  const stale = await expired(env.ACCESS_TOKEN_SECRET);
  await logout(
    req("logout", access(stale) + "; " + incoming(a.refreshToken)),
    undefined,
  );
  expect((await rotate(a.refreshToken)).status).toBe(401);
});
it("rejects expired refresh and invalid payloads", async () => {
  expect((await rotate(await expired(env.REFRESH_TOKEN_SECRET))).status).toBe(
    401,
  );
  expect(
    (await refresh(req("refresh", "", { refreshToken: [] }), undefined)).status,
  ).toBe(400);
});
it("detects post-grace replay and revokes that family", async () => {
  const a = await signIn();
  const next = (await (await rotate(a.refreshToken)).json()).data;
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(Date.now() + 31000);
    expect((await rotate(a.refreshToken)).status).toBe(401);
    expect((await rotate(next.refreshToken)).status).toBe(401);
  } finally {
    vi.useRealTimers();
  }
});
it("never signs in an unrelated provider by matching email", async () => {
  await expect(
    oauthUser({ email, fullName: "Fixture", googleId: "fixture" }),
  ).rejects.toMatchObject({ statusCode: 409 });
  await expect(
    oauthUser({ email, fullName: "Fixture", microsoftId: "test:fixture" }),
  ).rejects.toMatchObject({ statusCode: 409 });
});

it("preserves a modern device when a legacy browser signs out", async () => {
  const modern = await signIn();
  const legacy = await User.findById(userId).orFail();
  const oldAccess = await new SignJWT({ userId, email, tokenVersion: 0 })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(new TextEncoder().encode(env.ACCESS_TOKEN_SECRET));
  const oldRefresh = await legacy.generateRefreshToken();
  await User.updateOne({ _id: userId }, { refreshToken: oldRefresh });
  await logout(
    req("logout", access(oldAccess) + "; " + incoming(oldRefresh)),
    undefined,
  );
  const guard = withAuth(async () => new Response("ok"));
  await expect(
    guard(req("me", access(oldAccess)), undefined),
  ).rejects.toMatchObject({ statusCode: 401 });
  expect((await rotate(oldRefresh)).status).toBe(401);
  expect(
    (await guard(req("me", access(modern.accessToken)), undefined)).status,
  ).toBe(200);
  expect((await rotate(modern.refreshToken)).status).toBe(200);
});

it("invalidates all devices after a password change", async () => {
  const a = await signIn(),
    b = await signIn();
  const response = await change(
    req("change-password", access(a.accessToken), {
      oldPassword: password,
      newPassword: "Changed2!",
    }),
    undefined,
  );
  expect(response.status).toBe(200);
  for (const token of [a, b])
    expect((await rotate(token.refreshToken)).status).toBe(401);
});

it("restores through me after access expiry and denies expired access on guarded routes", async () => {
  const user = await User.findById(userId).orFail();
  const old = await user.generateRefreshToken();
  await User.updateOne({ _id: userId }, { refreshToken: old });
  const stale = await expired(env.ACCESS_TOKEN_SECRET);
  const cookie = access(stale) + "; " + incoming(old);
  const guard = withAuth(async () => new Response("ok"));
  await expect(guard(req("me", cookie), undefined)).rejects.toMatchObject({
    statusCode: 401,
  });
  const response = await me(req("me", cookie, undefined, "GET"), undefined);
  expect((await response.json()).data.user.email).toBe(email);
  expect(response.headers.get("set-cookie")).toContain("refreshToken=");
});

it("allows a password reset link to be consumed once under concurrency", async () => {
  const user = await User.findById(userId).orFail();
  const {
    unhasedToken: token,
    hashedToken,
    tokenExpiry,
  } = user.generateTemporaryToken();
  await User.updateOne(
    { _id: userId },
    {
      forgotPasswordToken: hashedToken,
      forgotPasswordTokenExpiry: tokenExpiry,
    },
  );
  const results = await Promise.all(
    ["ResetNew1!", "ResetNew2!"].map((newPassword) =>
      reset(req("reset-password/" + token, "", { newPassword }), {
        params: Promise.resolve({ token }),
      }),
    ),
  );
  expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
});
