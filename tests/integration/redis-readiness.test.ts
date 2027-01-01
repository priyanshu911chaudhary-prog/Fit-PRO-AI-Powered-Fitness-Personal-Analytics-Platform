import { expect, it } from "vitest";
import { closeRedisConnection, ensureRedisConnected, getRedisClient } from "@/lib/redis/client";

it("shares Redis startup while the socket is connected but the readiness check is pending",async () => {
  const client = getRedisClient();
  let second: Promise<boolean> | undefined;
  client.once("connect",() => {
    second = ensureRedisConnected(client);
  });
  try {
    const first = await ensureRedisConnected(client);
    expect(first).toBe(true);
    expect(await second).toBe(true);
    expect(await client.ping()).toBe("PONG");
  } finally {
    await closeRedisConnection();
  }
});
