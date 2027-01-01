import { expect, it } from "vitest";
import { analyzeWeeks, reviewGoal, tacticSchema, weekDates } from "@/lib/weekly-coach";

it("uses completed Monday weeks across year boundaries", () => {
  const dates = weekDates("2027-01-03");
  expect(dates.previous[0]).toBe("2026-12-21");
  expect(dates.earlier[0]).toBe("2026-12-14");
  expect(dates.next).toBe("2027-01-04");
});

it("counts distinct logging days and matches each completed workout to at most one plan day", () => {
  const weeks = weekDates("2027-01-04");
  const days = [...weeks.earlier,...weeks.previous].map(date => ({
    date, workouts:0, meals:0, waterEntries:1, waterMl:100, proteinG:0, sessions:[] as string[][],
  }));
  days[7].workouts = 2;
  days[7].sessions = [["a","b"],["a"]];
  days[8].sessions = [["c"]];
  days[8].workouts = 1;
  days[1].meals = 4;
  const result = analyzeWeeks(days,[["a"],["a","b"],["d"]]);
  expect(result.adherence).toEqual({matched:2, planned:3});
  expect(result.previous).toEqual({workout:2, water:7, meal:0});
  expect(result.earlier.meal).toBe(1);
  expect(result.focus).toBe("meal");
  expect(result.target).toBe(1);
  expect(analyzeWeeks(days,[]).adherence).toBeNull();
  expect(reviewGoal(days.slice(7),"workout",3)).toMatchObject({logged:2, met:false});
  expect(reviewGoal(days.slice(7),"water",7)).toMatchObject({logged:7, met:true});
});

it("rejects model-proposed changes to record ownership, numbers or instructions", () => {
  expect(tacticSchema.safeParse({tactic:"routine",target:99}).success).toBe(false);
  expect(tacticSchema.safeParse({tactic:"routine",user:"other"}).success).toBe(false);
  expect(tacticSchema.safeParse({tactic:"delete"}).success).toBe(false);
});

it("does not give credit for incomplete plan mappings", () => {
  const dates = weekDates("2026-12-30");
  const days = [...dates.earlier,...dates.previous].map(date => ({
    date,workouts:0,meals:0,waterEntries:0,waterMl:0,proteinG:0,sessions:[],
  }));
  expect(analyzeWeeks(days,[[""]]).adherence).toBeNull();
  expect(analyzeWeeks(days,[])).toMatchObject({focus:"meal",target:1});
});
