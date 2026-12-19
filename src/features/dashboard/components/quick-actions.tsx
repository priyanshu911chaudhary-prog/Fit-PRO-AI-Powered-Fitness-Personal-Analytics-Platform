"use client";

import Link from "next/link";
import { ArrowUpRight, Droplet, Dumbbell, Utensils } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DashboardStats } from "../types";

interface QuickActionsProps {
  water?: DashboardStats["waterToday"];
  addingWater: boolean;
  onQuickAddWater: (ml: number) => void;
}

export function QuickActions({ water, addingWater, onQuickAddWater }: QuickActionsProps) {
  const percent = Math.min(100, Math.max(0, water?.percentage ?? 0));
  return (
    <section aria-labelledby="log-activity" className="journal-log-section">
      <h2 id="log-activity">Log activity</h2>
      <div className="journal-activity-grid">
        <Link href="/workout" className="journal-activity journal-activity-training">
          <Dumbbell size={24} aria-hidden="true" />
          <div><h3>Workout</h3><p>Exercises, sets and reps</p></div>
          <ArrowUpRight className="journal-activity-arrow" size={17} aria-hidden="true" />
        </Link>
        <Link href="/meal" className="journal-activity journal-activity-meal">
          <Utensils size={24} aria-hidden="true" />
          <div><h3>Meal</h3><p>Foods, portions and macros</p></div>
          <ArrowUpRight className="journal-activity-arrow" size={17} aria-hidden="true" />
        </Link>
        <div className="journal-activity journal-activity-water">
          <div className="journal-water-top">
            <Link href="/water" className="journal-water-link"><Droplet size={22} aria-hidden="true" /><h3>Water</h3><ArrowUpRight size={16} aria-hidden="true" /></Link>
            <div className="journal-water-meter">
              <span>{water?.totalMl ?? 0} / {water?.targetMl ?? 2500} ml</span>
              <progress aria-label="Today's water goal" max={100} value={percent} />
            </div>
          </div>
          <div className="journal-water-buttons">
            {[250, 500].map((amount) => <Button key={amount} size="sm" variant="outline" disabled={addingWater} onClick={() => onQuickAddWater(amount)}>+{amount} ml</Button>)}
          </div>
        </div>
      </div>
    </section>
  );
}
