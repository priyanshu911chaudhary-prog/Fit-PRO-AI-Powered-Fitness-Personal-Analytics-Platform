import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiResponse } from "@/lib/api/api-response";
import { withAuth } from "@/lib/api/with-auth";
import { withHandler } from "@/lib/api/with-handler";
import { validateQuery } from "@/lib/api/with-validation";
import { resolveUserTargets } from "@/lib/leaderboard/targets";
import { formatInTimezone, getUserTimezone } from "@/lib/timezone";
import { getReviewDates, summarizeWeeklyProgress, type ReviewDay } from "@/lib/weekly-progress";
import { readJournal } from "@/lib/weekly-journal";

const querySchema = z.object({ week: z.enum(["current", "previous"]).default("current") });

export const GET = withHandler(withAuth(async (req: NextRequest, _ctx, { userId }) => {
  const { week } = await validateQuery(req, querySchema);
  const timezone = getUserTimezone(req);
  const dates = getReviewDates(formatInTimezone(new Date(), timezone), week);
  const [journal, targets] = await Promise.all([
    readJournal(userId,timezone,dates),
    resolveUserTargets(userId),
  ]);
  const days: ReviewDay[] = journal.map(({date,workouts,meals,proteinG,waterEntries,waterMl}) =>
    ({date,workouts,meals,proteinG,waterEntries,waterMl}));

  return NextResponse.json(new ApiResponse(200, "Weekly progress review fetched", summarizeWeeklyProgress(days, targets)), {
    headers: { "Cache-Control": "private, no-store" },
  });
}));
