import { ensureRedisConnected, getRedisClient } from "@/lib/redis/client";
import { WeeklyLeaderboardEntry } from "@/models/weeklyLeaderboardEntry";
import { LeaderboardParticipantRank } from "./types";
import { logger } from "@/lib/logger";

export const LEADERBOARD_REDIS_TTL = 30 * 24 * 60 * 60; // 30 days

export function getLeaderboardRedisKey(weekStart: string): string {
  return `leaderboard:weekly:${weekStart}`;
}

/**
 * Assigns standard competition ranking (1, 1, 3) to an array of sorted participants.
 */
export function assignCompetitionRanks<
  T extends { scoreBasisPoints: number; rank?: number; displayName?: string; userId?: string }
>(sortedEntries: T[], baseOffset = 0): (T & { rank: number })[] {
  if (sortedEntries.length === 0) return [];

  const ranked: (T & { rank: number })[] = [];
  let currentRank = 1 + baseOffset;

  for (let i = 0; i < sortedEntries.length; i++) {
    if (i > 0) {
      if (sortedEntries[i].scoreBasisPoints === sortedEntries[i - 1].scoreBasisPoints) {
        // Tied with previous participant: keep same rank
        ranked.push({
          ...sortedEntries[i],
          rank: ranked[i - 1].rank,
        });
        continue;
      } else {
        // New lower score: rank accounts for all preceding positions
        currentRank = i + 1 + baseOffset;
      }
    }
    ranked.push({
      ...sortedEntries[i],
      rank: currentRank,
    });
  }

  return ranked;
}

// Serialize score, expiry and revision together. Retain revision tombstones
// after removals so delayed lower revisions cannot resurrect an old score.
async function project(week: string, member: string, score: number | null, revision?: number) {
  const redis = getRedisClient();
  if (!await ensureRedisConnected(redis)) throw new Error("Ranking store unavailable");
  const key = getLeaderboardRedisKey(week);
  await redis.eval(`
    if redis.call("EXISTS", KEYS[3]) == 1 then return redis.error_reply("Ranking rebuild active") end
    local previous = tonumber(redis.call("HGET", KEYS[2], ARGV[1]) or "0")
    if ARGV[3] ~= "" and previous > tonumber(ARGV[3]) then return 0 end
    if ARGV[2] == "" then
      redis.call("ZREM", KEYS[1], ARGV[1])
    else
      redis.call("ZADD", KEYS[1], ARGV[2], ARGV[1])
      redis.call("EXPIRE", KEYS[1], ARGV[4])
    end
    if ARGV[3] ~= "" then
      redis.call("HSET", KEYS[2], ARGV[1], ARGV[3])
      redis.call("EXPIRE", KEYS[2], ARGV[4])
    end
    return 1
  `, 3, key, key + ":revisions", "lock:leaderboard:reconcile:" + week,
    member, score ?? "", revision ?? "", LEADERBOARD_REDIS_TTL);
}

export function updateRedisLeaderboardScore(week: string, member: string, score: number, revision?: number) {
  return project(week, member, score, revision);
}

export function removeRedisLeaderboardParticipant(week: string, member: string, revision?: number) {
  return project(week, member, null, revision);
}

/**
 * Rebuilds the Redis sorted set from durable MongoDB records for a given week.
 * Protected by distributed lock and atomic rename to prevent race conditions
 * or intermediate empty states while re-ranking.
 */
export async function rebuildRedisLeaderboard(weekStart: string): Promise<number> {
  const redis = getRedisClient();
  const key = getLeaderboardRedisKey(weekStart);
  const lockKey = `lock:leaderboard:reconcile:${weekStart}`;
  const owner = crypto.randomUUID();
  const tempKey = key + ":reconcile:" + owner;
  if (!await ensureRedisConnected(redis)) throw new Error("Ranking store unavailable");
  if (!await redis.set(lockKey, owner, "PX", 30000, "NX")) return 0;
  try {
    const rows = await WeeklyLeaderboardEntry.find({ weekStart }).select("user scoreBasisPoints isEligible +revision").lean();
    const pipeline = redis.pipeline();
    let count = 0;
    for (const row of rows) {
      if (row.isEligible) {
        pipeline.zadd(tempKey, row.scoreBasisPoints, String(row.user));
        count++;
      }
      pipeline.hset(tempKey + ":revisions", String(row.user), row.revision ?? 0);
    }
    pipeline.expire(tempKey, LEADERBOARD_REDIS_TTL);
    pipeline.expire(tempKey + ":revisions", LEADERBOARD_REDIS_TTL);
    const replies = await pipeline.exec();
    if (!replies || replies.some(([error]) => error)) throw new Error("Incomplete ranking rebuild");
    await redis.eval(`
      if redis.call("GET", KEYS[1]) ~= ARGV[1] then return redis.error_reply("Rebuild lock expired") end
      for i = 2, 3 do
        if redis.call("EXISTS", KEYS[i]) == 1 then redis.call("RENAME", KEYS[i], KEYS[i+2])
        else redis.call("DEL", KEYS[i+2]) end
      end
      return 1
    `, 5, lockKey, tempKey, tempKey + ":revisions", key, key + ":revisions", owner);
    return count;
  } finally {
    await redis.del(tempKey, tempKey + ":revisions").catch(() => {});
    await redis.eval("if redis.call('GET',KEYS[1]) == ARGV[1] then return redis.call('DEL',KEYS[1]) end",
      1, lockKey, owner).catch(() => {});
  }
}

/**
 * Retrieves the rank and score for a specific user using standard competition ranking.
 * In competition ranking, Rank = 1 + count of members with score strictly greater than user's.
 */
export async function getUserLeaderboardRank(
  weekStart: string,
  userId: string
): Promise<{
  rank: number | null;
  scoreBasisPoints: number | null;
  displayScore: number | null;
}> {
  const redis = getRedisClient();
  const key = getLeaderboardRedisKey(weekStart);

  try {
    const rawScore = await redis.zscore(key, userId);
    if (rawScore === null || rawScore === undefined) {
      // Not in Redis set, check MongoDB
      return await getUserLeaderboardRankFromMongo(weekStart, userId);
    }

    const scoreBasisPoints = Number(rawScore);
    // Count how many participants have score > scoreBasisPoints
    const higherCount = await redis.zcount(key, `(${scoreBasisPoints}`, "+inf");
    const rank = higherCount + 1;

    return {
      rank,
      scoreBasisPoints,
      displayScore: +(scoreBasisPoints / 100).toFixed(2),
    };
  } catch {
    // Redis fallback
    return await getUserLeaderboardRankFromMongo(weekStart, userId);
  }
}

async function getUserLeaderboardRankFromMongo(
  weekStart: string,
  userId: string
): Promise<{
  rank: number | null;
  scoreBasisPoints: number | null;
  displayScore: number | null;
}> {
  const entry = await WeeklyLeaderboardEntry.findOne({
    weekStart,
    user: userId,
  });

  if (!entry || !entry.isEligible) {
    return {
      rank: null,
      scoreBasisPoints: entry ? entry.scoreBasisPoints : null,
      displayScore: entry ? entry.displayScore : null,
    };
  }

  // Count how many eligible participants have a strictly higher score
  const higherCount = await WeeklyLeaderboardEntry.countDocuments({
    weekStart,
    isEligible: true,
    scoreBasisPoints: { $gt: entry.scoreBasisPoints },
  });

  return {
    rank: higherCount + 1,
    scoreBasisPoints: entry.scoreBasisPoints,
    displayScore: entry.displayScore,
  };
}

/**
 * Retrieves the paginated leaderboard ranking list for a given week.
 * Resolves display names from MongoDB and assigns standard competition ranks (1, 1, 3).
 */
export async function getLeaderboardRankings(
  weekStart: string,
  limit = 20,
  offset = 0
): Promise<{
  entries: LeaderboardParticipantRank[];
  total: number;
}> {
  const redis = getRedisClient();
  const key = getLeaderboardRedisKey(weekStart);

  const userScores: { userId: string; score: number }[] = [];
  let total = 0;
  let usedRedis = false;

  try {
    total = await redis.zcard(key);
    if (total > 0) {
      // zrevrange with scores: [member1, score1, member2, score2, ...]
      const range = await redis.zrevrange(key, offset, offset + limit - 1, "WITHSCORES");
      for (let i = 0; i < range.length; i += 2) {
        userScores.push({
          userId: range[i],
          score: Number(range[i + 1]),
        });
      }
      usedRedis = true;
    }
  } catch (error) {
    logger.warn(
      "Redis error querying leaderboard; falling back to MongoDB",
      { weekStart, error: (error as Error).message }
    );
  }

  // Fallback to MongoDB if Redis was empty or failed
  if (!usedRedis || userScores.length === 0) {
    return await getLeaderboardRankingsFromMongo(weekStart, limit, offset);
  }

  // Enrich with display names and snapshot data from MongoDB
  const userIds = userScores.map((u) => u.userId);
  const entries = await WeeklyLeaderboardEntry.find({
    weekStart,
    user: { $in: userIds },
    isEligible: true,
  }).select("user displayNameSnapshot scoreBasisPoints displayScore");

  const entryMap = new Map(entries.map((e) => [e.user.toString(), e]));

  if (userScores.some(u => entryMap.get(u.userId)?.scoreBasisPoints !== u.score)) {
    return getLeaderboardRankingsFromMongo(weekStart, limit, offset);
  }

  const enriched = userScores.map((u) => {
    const doc = entryMap.get(u.userId);
    return {
      userId: u.userId,
      displayName: doc?.displayNameSnapshot || "Athlete",
      scoreBasisPoints: u.score,
      displayScore: doc ? doc.displayScore : +(u.score / 100).toFixed(2),
      isEligible: true,
    };
  });

  // Calculate actual competition ranks accounting for ties and page offset
  // To get the exact starting rank of the first item at offset, query higher count
  let startingRankOffset = offset;
  if (enriched.length > 0) {
    try {
      const topScore = enriched[0].scoreBasisPoints;
      const countHigher = await redis.zcount(key, `(${topScore}`, "+inf");
      startingRankOffset = countHigher;
    } catch {
      // fallback
    }
  }

  const ranked = assignCompetitionRanks(enriched, startingRankOffset);

  return {
    entries: ranked,
    total,
  };
}

async function getLeaderboardRankingsFromMongo(
  weekStart: string,
  limit: number,
  offset: number
): Promise<{
  entries: LeaderboardParticipantRank[];
  total: number;
}> {
  const [total, docs] = await Promise.all([
    WeeklyLeaderboardEntry.countDocuments({ weekStart, isEligible: true }),
    WeeklyLeaderboardEntry.find({ weekStart, isEligible: true })
      .sort({ scoreBasisPoints: -1, displayNameSnapshot: 1, _id: 1 })
      .skip(offset)
      .limit(limit)
      .select("user displayNameSnapshot scoreBasisPoints displayScore"),
  ]);

  if (docs.length === 0) {
    return { entries: [], total };
  }

  // Find how many entries have a higher score than the first entry in this page
  const countHigher = await WeeklyLeaderboardEntry.countDocuments({
    weekStart,
    isEligible: true,
    scoreBasisPoints: { $gt: docs[0].scoreBasisPoints },
  });

  const formatted = docs.map((d) => ({
    userId: d.user.toString(),
    displayName: d.displayNameSnapshot || "Athlete",
    scoreBasisPoints: d.scoreBasisPoints,
    displayScore: d.displayScore,
    isEligible: true,
  }));

  const ranked = assignCompetitionRanks(formatted, countHigher);

  return {
    entries: ranked,
    total,
  };
}
