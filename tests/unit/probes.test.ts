import { afterEach, expect, it, vi } from "vitest";
import { GET as ready } from "@/app/api/health/ready/route";
import { GET as live } from "@/app/api/health/live/route";

const { ping, command } = vi.hoisted(() => ({ ping: vi.fn(), command: vi.fn() }));
vi.mock("@/lib/db", () => ({ connectDB: async () => ({ connection: { db: { command } } }) }));
vi.mock("@/lib/redis/client", () => ({
  ensureRedisConnected: async () => true,
  getRedisClient: () => ({ ping }),
}));
afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

it("liveness performs no dependency calls and cannot be cached", async () => {
  const result = await live();
  expect(result.status).toBe(200);
  expect(result.headers.get("cache-control")).toContain("no-store");
  expect(command).not.toHaveBeenCalled();
  expect(ping).not.toHaveBeenCalled();
});

it("active checks distinguish Redis degradation from database unavailability", async () => {
  command.mockResolvedValueOnce({ ok: 1 }).mockRejectedValueOnce(Error("private-db"));
  ping.mockRejectedValueOnce(Error("private-cache")).mockResolvedValueOnce("PONG");
  const degraded = await ready();
  expect(degraded.status).toBe(200);
  expect(await degraded.json()).toMatchObject({ status: "degraded" });
  const failed = await ready();
  expect(failed.status).toBe(503);
  expect(failed.headers.get("cache-control")).toContain("no-store");
  expect(await failed.text()).not.toContain("private");
});

it("bounds hanging probes and shares simultaneous dependency checks", async () => {
  vi.useFakeTimers();
  command.mockReturnValue(new Promise(() => {}));
  ping.mockReturnValue(new Promise(() => {}));
  const requests = Array.from({ length: 12 }, () => ready());
  await vi.advanceTimersByTimeAsync(1600);
  expect((await Promise.all(requests)).every((r) => r.status === 503)).toBe(true);
  expect(command).toHaveBeenCalledTimes(1);
  expect(ping).toHaveBeenCalledTimes(1);
});
