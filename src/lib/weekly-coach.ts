import { z } from "zod";
import { shiftCalendarDay } from "./nutrition-engine";
import { getReviewDates, type ReviewDay } from "./weekly-progress";

export const tacticSchema = z.strictObject({ tactic: z.enum(["routine", "reminder", "review"]) });
export type Focus = "meal" | "water" | "workout";
export type JournalDay = ReviewDay & { sessions: string[][] };

export function weekDates(today: string) {
  const previous = getReviewDates(today, "previous");
  return {
    earlier: previous.map(date => shiftCalendarDay(date,-7)),
    previous,
    current: shiftCalendarDay(previous[0],7),
    next: shiftCalendarDay(previous[0],14),
  };
}

function counts(days: ReviewDay[]) {
  return {
    meal: days.filter(day => day.meals > 0).length,
    water: days.filter(day => day.waterEntries > 0).length,
    workout: days.filter(day => day.workouts > 0).length,
  };
}

// Maximum bipartite matching handles overlapping exercise lists without reusing logs.
function matchSessions(plan: string[][], sessions: string[][]) {
  const assigned = new Map<number,number>();
  function assign(day: number, seen: Set<number>): boolean {
    return sessions.some((session, index) => {
      if (seen.has(index) || !plan[day].every(id => session.includes(id))) return false;
      seen.add(index);
      const prior = assigned.get(index);
      if (prior !== undefined && !assign(prior,seen)) return false;
      assigned.set(index,day);
      return true;
    });
  }
  plan.forEach((_,i) => assign(i,new Set()));
  return assigned.size;
}

export function analyzeWeeks(days: JournalDay[], plan: string[][]) {
  if (days.length !== 14) throw new Error("Two complete weeks required");
  const earlier = counts(days.slice(0,7));
  const last = days.slice(7);
  const previous = counts(last);
  const adherence = plan.length && plan.every(day => day.length && day.every(Boolean))
    ? { planned:plan.length, matched:matchSessions(plan,last.flatMap(day => day.sessions)) }
    : null;
  // Compare daily meal and water coverage. Only propose workout logging against a known plan.
  const focus: Focus = previous.meal < previous.water ? "meal"
    : previous.water < previous.meal ? "water"
    : adherence && adherence.matched < adherence.planned && previous.meal > 0 ? "workout"
    : previous.water < earlier.water ? "water" : "meal";
  const target = focus === "workout" ? Math.min(7, plan.length,previous.workout+1) : Math.min(7,previous[focus]+1);
  return { earlier, previous, adherence, focus, target, from:days[0].date, through:last[6].date };
}

export function reviewGoal(days: ReviewDay[], focus: Focus, target: number) {
  const logged = counts(days)[focus];
  return { logged, met:logged >= target };
}

export type Evidence = ReturnType<typeof analyzeWeeks>;
export type WeeklyProposal = {
  id: string;
  start: string;
  zone: string;
  status: "approved" | "pending" | "dismissed";
  focus: Focus;
  target: number;
  evidence: Evidence;
  tactic: z.infer<typeof tacticSchema>["tactic"];
  source: string;
  provider: "gemini" | "local";
  decidedAt?: string;
};
type Progress = WeeklyProposal & ReturnType<typeof reviewGoal>;
export type WeeklyState = {forWeek: string; next: WeeklyProposal | null; current: Progress | null; completed: Progress | null};
