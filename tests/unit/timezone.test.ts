import { describe, expect, it } from "vitest";
import { getDayBoundsInTimezone } from "@/lib/timezone";

describe("Journal day boundaries", () => {
  it.each([
    ["UTC", "2026-05-20", "2026-05-20T00:00:00.000Z", "2026-05-20T23:59:59.999Z"],
    ["Pacific/Kiritimati", "2026-05-20", "2026-05-19T10:00:00.000Z", "2026-05-20T09:59:59.999Z"],
    ["America/New_York", "2026-03-08", "2026-03-08T05:00:00.000Z", "2026-03-09T03:59:59.999Z"],
    ["America/New_York", "2026-11-01", "2026-11-01T04:00:00.000Z", "2026-11-02T04:59:59.999Z"],
  ])("uses the exact local calendar day in %s on %s", (zone, date, start, end) => {
    const bounds = getDayBoundsInTimezone(zone, date);
    expect(bounds.startOfDay.toISOString()).toBe(start);
    expect(bounds.endOfDay.toISOString()).toBe(end);
    expect(bounds.todayStr).toBe(date);
  });
});
