import { requestContext } from "@/lib/request-context";
import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { logger, safeFields } from "@/lib/logger";
import { withHandler } from "@/lib/api/with-handler";
import { sendEmail } from "@/lib/email";
import { getCachedOrFetch } from "@/lib/cache/redis-cache";

vi.mock("@/lib/db", () => ({ connectDB: vi.fn() }));
vi.mock("@/lib/redis/client", () => ({
  ensureRedisConnected: async () => true,
  getRedisClient: () => ({ get: async () => "123" }),
}));
afterEach(() => vi.restoreAllMocks());

it("keeps recipients, cache keys and dynamic IDs out of operational events", async () => {
  const log = vi.spyOn(logger, "info");
  const marker = "private-fixture";
  await sendEmail({
    email: marker + "@example.com",
    subject: marker,
    mailgenContent: { body: { name: marker, intro: marker } },
  });
  await getCachedOrFetch("dashboard:" + marker, 30, async () => 0);
  const response = await withHandler(async () => new Response("ok"))(
    new NextRequest("http://localhost/api/water/" + marker),
    {},
  );
  expect(JSON.stringify(log.mock.calls)).not.toContain(marker);
  expect(log).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({
      event: "api.request",
      path: "/api/water/[id]",
      requestId: response.headers.get("x-request-id"),
      durationMs: expect.any(Number),
      outcome: "success",
    }),
  );
  expect(log).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({ event: "cache.lookup", outcome: "hit" }),
  );
});

it("classifies returned server failures without inspecting response bodies", async () => {
  const log = vi.spyOn(logger, "error");
  await withHandler(async () => new Response("private", { status: 503 }))(
    new NextRequest("http://localhost/api/water"),
    {},
  );
  expect(log).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({ event: "api.request", outcome: "server_error" }),
  );
  expect(JSON.stringify(log.mock.calls)).not.toContain("private");
});

it("drops unknown, nested and free-form metadata before serialization", () => {
  expect(
    safeFields({
      event: "job.failed",
      status: 503,
      error: "secret",
      jobId: "secret",
      key: "secret",
      namespace: "secret",
      headers: { cookie: "secret" },
      queue: { message: "secret" },
    }),
  ).toEqual({ event: "job.failed", status: 503 });
});

it("isolates correlation across overlapping requests", async () => {
  const handler = withHandler(async () => {
    await new Promise((resolve) => setTimeout(resolve, 1));
    return new Response(requestContext.getStore());
  });
  const responses = await Promise.all(
    Array.from({ length: 10 }, () => handler(new NextRequest("http://localhost/api/water"), {})),
  );
  const ids = responses.map((response) => response.headers.get("x-request-id"));
  expect(new Set(ids).size).toBe(10);
  expect(await Promise.all(responses.map((response) => response.text()))).toEqual(ids);
  expect(requestContext.getStore()).toBeUndefined();
});
