import { WorkoutLog } from "@/models/workoutLog";
import { formatInTimezone } from "@/lib/timezone";

function shift(day: string, days: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// The labels are calendar dates, so stepping in UTC avoids DST offsets.
// Read legacy rows once. A missing or blank date uses local createdAt, and
// padded strings must still count after trimming, even in later windows.
export async function getWorkoutStreak(user: string, today: string, zone: string) {
  let cursor = today;
  let width = 32;
  let streak = 0;
  const days = new Set<string>();
  for (;;) {
    const first = shift(cursor, 1 - width);
    const range = { date: { $gte: first, $lt: shift(cursor, 1) } };
    const filter = cursor === today
      ? { user, $or: [
          range,
          { date: null },
          // Non-digit prefixes include whitespace before a stored date.
          { date: { $lt: "0" } },
          { date: { $gte: ":" } },
        ] }
      : { user, ...range };
    const rows = await WorkoutLog.find(filter).select("date createdAt -_id").lean();
    for (const row of rows) {
      const label = typeof row.date === "string" ? row.date.trim() : "";
      days.add(label || formatInTimezone(row.createdAt, zone));
    }
    if (cursor === today && !days.has(today)) cursor = shift(today, -1);
    while (cursor >= first) {
      if (!days.has(cursor)) return streak;
      streak++;
      cursor = shift(cursor, -1);
    }
    // No fixed cutoff for long streaks. Bound each subsequent round trip.
    width = Math.min(width * 4, 512);
  }
}
