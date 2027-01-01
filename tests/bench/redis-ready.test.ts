import { expect, test } from "vitest";
import { writeFileSync } from "node:fs";
import { closeRedisConnection, ensureRedisConnected, getRedisClient } from "@/lib/redis/client";

test("measure requests arriving during the Redis ready check",async () => {
  const rows = [];
  for(let trial=1;trial<=3;trial++) {
    for(let i=0;i<11;i++) {
      const client = getRedisClient();
      const requests: Promise<boolean>[] = [];
      client.once("connect",()=> {
        for(let n=0;n<5;n++) requests.push(ensureRedisConnected(client));
      });
      try {
        const start = performance.now();
        expect(await ensureRedisConnected(client)).toBe(true);
        const results = await Promise.all(requests);
        const ms = performance.now()-start;
        expect(results).toHaveLength(5);
        if(i) rows.push({trial,ms,ready:results.filter(Boolean).length});
      } finally {
        await closeRedisConnection();
      }
    }
  }
  writeFileSync("coverage/readiness.json",JSON.stringify({rows}));
});
