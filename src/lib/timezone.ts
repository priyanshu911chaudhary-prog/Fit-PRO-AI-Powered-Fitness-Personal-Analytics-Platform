/**
 * Timezone helpers for day-based operations (X-Timezone header)
 */

export function getUserTimezone(req: Request): string {
  const tzHeader = req.headers.get("x-timezone")?.trim();
  if (!tzHeader) return "UTC";

  try {
    // Validate whether timezone is a valid IANA identifier
    Intl.DateTimeFormat(undefined, { timeZone: tzHeader });
    return tzHeader;
  } catch {
    return "UTC";
  }
}

export function formatInTimezone(date: Date | string | number | undefined | null, timeZone = "UTC"): string {
  if (!date) {
    return new Date().toISOString().split("T")[0];
  }

  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) {
    return new Date().toISOString().split("T")[0];
  }

  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return formatter.format(d); // Output format: YYYY-MM-DD
  } catch {
    try {
      return d.toISOString().split("T")[0];
    } catch {
      return new Date().toISOString().split("T")[0];
    }
  }
}

/** Returns the UTC instants covering a local calendar day, including DST transitions. */
export function getDayBoundsInTimezone(timeZone = "UTC", targetDate: Date | string = new Date()): {
  startOfDay: Date;
  endOfDay: Date;
  todayStr: string;
} {
  const todayStr = typeof targetDate === "string" ? targetDate : formatInTimezone(targetDate, timeZone);
  const midnight = Date.parse(`${todayStr}T00:00:00Z`);
  const dayMs = 24 * 60 * 60 * 1000;
  if (timeZone === "UTC") {
    return { startOfDay: new Date(midnight), endOfDay: new Date(midnight + dayMs - 1), todayStr };
  }

  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const tomorrowStr = new Date(midnight + dayMs).toISOString().slice(0, 10);

  function findBoundary(date: string, nominalMidnight: number) {
    let low = nominalMidnight - dayMs;
    let high = nominalMidnight + dayMs;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (formatter.format(middle) < date) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  return {
    startOfDay: new Date(findBoundary(todayStr, midnight)),
    endOfDay: new Date(findBoundary(tomorrowStr, midnight + dayMs) - 1),
    todayStr,
  };
}
