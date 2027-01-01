"use client";

import { WeeklyCoachCard } from "./weekly-coach-card";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ArrowUpRight, CalendarDays, Droplet, Dumbbell, Lightbulb, Utensils } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import type { ReviewWeek, WeeklyProgressReview } from "@/lib/weekly-progress";

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: "long", timeZone: "UTC" });
const monthDay = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const reviewDate = (date: string) => new Date(`${date}T00:00:00Z`);
const weeks = { current: "This week", previous: "Last week" } as const;

export function WeeklyProgressCard({ userId }: { userId: string }) {
  const [week, setWeek] = useState<ReviewWeek>("current");
  const review = useQuery({
    queryKey: ["weekly-review", userId, week],
    queryFn: async ({ signal }) => (await apiClient<WeeklyProgressReview>(`/api/dashboard/weekly-review?week=${week}`, { signal })).data,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const data = review.data;

  return (
    <Card role="region" aria-labelledby="weekly-progress-heading">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="weekly-progress-heading" className="text-lg font-bold tracking-tight">Weekly progress review</h2>
          {data && <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
              <CalendarDays size={15} aria-hidden="true" />
              {monthDay.formatRange(reviewDate(data.days[0].date), reviewDate(data.days[data.days.length - 1].date))}
            </span>
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
              {data.trackedDays} of {data.days.length} days logged
            </span>
          </div>}
        </div>
        <div className="flex gap-1">
          {(Object.keys(weeks) as ReviewWeek[]).map((option) => (
            <Button key={option} type="button" size="sm" variant={week === option ? "secondary" : "ghost"}
              aria-pressed={week === option} onClick={() => setWeek(option)}>{weeks[option]}</Button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {review.isPending && <p role="status" className="text-sm text-muted-foreground">Loading your review…</p>}
        {review.isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          <p>Your weekly review could not be loaded.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void review.refetch()}>Try again</Button>
        </div>}
        {data && <>
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="journal-week-metric">
              <dt className="text-sm text-muted-foreground">Workouts</dt>
              <dd className="font-semibold">{data.workouts} / {data.targets.weeklyWorkoutGoal}</dd>
              <dd><progress aria-label="Weekly workout goal" max={data.targets.weeklyWorkoutGoal} value={Math.min(data.workouts, data.targets.weeklyWorkoutGoal)} /></dd>
              <dd className="text-xs text-muted-foreground">Weekly workout target</dd>
            </div>
            <div className="journal-week-metric">
              <dt className="text-sm text-muted-foreground">Protein</dt>
              <dd className="font-semibold">{number.format(data.proteinG)} / {number.format(data.proteinTargetToDate)} g</dd>
              <dd><progress aria-label="Protein goal for the days shown" max={data.proteinTargetToDate} value={Math.min(data.proteinG, data.proteinTargetToDate)} /></dd>
              <dd className="text-xs text-muted-foreground">{data.proteinDaysAtTarget} of {data.days.length} days met {data.targets.dailyProteinTarget} g</dd>
            </div>
            <div className="journal-week-metric">
              <dt className="text-sm text-muted-foreground">Water</dt>
              <dd className="font-semibold">{number.format(data.waterMl)} / {number.format(data.hydrationTargetToDate)} ml</dd>
              <dd><progress aria-label="Water goal for the days shown" max={data.hydrationTargetToDate} value={Math.min(data.waterMl, data.hydrationTargetToDate)} /></dd>
              <dd className="text-xs text-muted-foreground">{data.hydrationDaysAtTarget} of {data.days.length} days met {number.format(data.targets.dailyHydrationTarget)} ml</dd>
            </div>
          </dl>
          <p className="text-xs text-muted-foreground">Compared with your current targets. Daily targets cover the days shown.</p>
          <div className="journal-week-tip">
            <Lightbulb size={20} aria-hidden="true" />
            <div>
              <h3 className="font-semibold">One thing to try</h3>
              <p className="mt-1">{data.suggestion}</p>
            </div>
          </div>
          {week === "current" && <WeeklyCoachCard userId={userId} />}
          <h3 className="font-semibold">Daily logs</h3>
          <ul className="journal-day-list" aria-label="Daily log links">
            {data.days.map(({ date, workouts, meals, waterEntries }) => (
              <li key={date} className="journal-day">
                <time dateTime={date}>
                  <span className="font-semibold">{weekday.format(reviewDate(date))}</span>
                  <span className="text-xs text-muted-foreground">{monthDay.format(reviewDate(date))}</span>
                </time>
                <div className="journal-day-links">
                  {workouts > 0 && <Link href={`/workout?date=${date}`}>
                    <Dumbbell size={15} aria-hidden="true" />{workouts} workout{workouts === 1 ? "" : "s"}<ArrowUpRight size={13} aria-hidden="true" />
                  </Link>}
                  {meals > 0 && <Link href={`/meal?date=${date}`}>
                    <Utensils size={15} aria-hidden="true" />{meals} meal{meals === 1 ? "" : "s"}<ArrowUpRight size={13} aria-hidden="true" />
                  </Link>}
                  {waterEntries > 0 && <Link href={`/water?date=${date}`}>
                    <Droplet size={15} aria-hidden="true" />{waterEntries} water {waterEntries === 1 ? "entry" : "entries"}<ArrowUpRight size={13} aria-hidden="true" />
                  </Link>}
                  {workouts + meals + waterEntries === 0 && <span className="text-sm text-muted-foreground">No entries logged</span>}
                </div>
              </li>
            ))}
          </ul>
        </>}
      </CardContent>
    </Card>
  );
}
