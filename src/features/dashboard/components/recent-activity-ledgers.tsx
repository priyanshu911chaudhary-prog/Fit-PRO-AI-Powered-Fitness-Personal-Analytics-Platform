import Link from "next/link";
import { ArrowUpRight, Dumbbell, Utensils } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardStats } from "../types";
import { formatSafeDate } from "../lib/dashboard-helpers";

interface RecentActivityLedgersProps {
  recentWorkouts?: DashboardStats["recentWorkouts"];
  recentMeals?: DashboardStats["recentMeals"];
}

export function RecentActivityLedgers({ recentWorkouts = [], recentMeals = [] }: RecentActivityLedgersProps) {
  const sections = [
    { title: "Recent workouts", action: "Log a workout", path: "/workout", icon: Dumbbell,
      entries: recentWorkouts.map((entry) => ({ id: entry._id, name: entry.workoutType, date: entry.date, detail: `${entry.duration} min · ${entry.exercisesCount} exercises` })) },
    { title: "Recent meals", action: "Log a meal", path: "/meal", icon: Utensils,
      entries: recentMeals.map((entry) => ({ id: entry._id, name: entry.mealType, date: entry.date, detail: `${entry.totalCalories} kcal` })) },
  ];
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {sections.map(({ title, action, path, icon: Icon, entries }) => (
        <Card key={title} className="journal-recent-card gap-2">
          <CardHeader><CardTitle><Icon size={18} aria-hidden="true" />{title}</CardTitle></CardHeader>
          <CardContent className="flex-1">
            {entries.length ? (
              <ul className="journal-recent-list">
                {entries.map(({ id, name, date, detail }) => <li key={id}>
                  <Link href={`${path}?date=${date}`}>
                    <span><strong>{name}</strong><small>{detail}</small></span>
                    <small>{formatSafeDate(date)}</small>
                  </Link>
                </li>)}
              </ul>
            ) : <p className="journal-empty">Nothing logged yet.</p>}
          </CardContent>
          <div className="journal-recent-action">
            <Link href={path} className="journal-text-link">{action} <ArrowUpRight size={15} aria-hidden="true" /></Link>
          </div>
        </Card>
      ))}
    </div>
  );
}
