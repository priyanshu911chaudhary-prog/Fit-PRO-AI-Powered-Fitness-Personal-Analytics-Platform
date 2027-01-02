"use client";

import React from "react";
import { Label } from "@/components/ui/label";
import { GOAL_OPTIONS, ACTIVITY_OPTIONS } from "../lib/constants";
import { cn } from "cn";

interface StepGoalsProps {
  fitnessGoal: string;
  setFitnessGoal: (val: string) => void;
  activityLevel: string;
  setActivityLevel: (val: string) => void;
}

export function StepGoals({
  fitnessGoal,
  setFitnessGoal,
  activityLevel,
  setActivityLevel,
}: StepGoalsProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 tabIndex={-1}>
          Your goals and activity
        </h2>
        <p className="text-xs text-muted-foreground">
          Choose a training goal and your usual level of activity.
        </p>
      </div>

      {/* Primary Goal Selector */}
      <div className="space-y-2">
        <Label className="text-xs font-semibold">Training goal</Label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {GOAL_OPTIONS.map((g) => {
            const isSelected = fitnessGoal === g.id;
            const Icon = g.icon;
            return (
              <button
                type="button"
                aria-pressed={isSelected}
                key={g.id}
                onClick={() => setFitnessGoal(g.id)}
                className={cn(
                  "text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 select-none",
                  isSelected
                    ? "border-emerald-500/50 bg-emerald-500/15 shadow-xs"
                    : "border-border/70 bg-background/50 hover:bg-muted/60"
                )}
              >
                <span
                  className={cn(
                    "size-8 rounded-xl flex items-center justify-center shrink-0 transition-colors",
                    isSelected
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "bg-muted/60 text-muted-foreground"
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <span className="space-y-0.5">
                  <span className="block text-xs font-bold text-foreground">{g.title}</span>
                  <span className="block text-xs text-muted-foreground leading-relaxed">{g.desc}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Daily Activity Level */}
      <div className="space-y-2 pt-2">
        <Label className="text-xs font-semibold">Daily activity</Label>
        <div className="space-y-1.5">
          {ACTIVITY_OPTIONS.map((lvl) => {
            const isSelected = activityLevel === lvl.id;
            return (
              <button
                type="button"
                aria-pressed={isSelected}
                key={lvl.id}
                onClick={() => setActivityLevel(lvl.id)}
                className={cn(
                  "w-full text-left flex flex-wrap items-center gap-1 justify-between p-2.5 px-3 rounded-xl border transition-all cursor-pointer select-none",
                  isSelected
                    ? "border-emerald-500/50 bg-emerald-500/15 text-foreground"
                    : "border-border/60 bg-background/40 hover:bg-muted/60 text-muted-foreground"
                )}
              >
                <span className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      "size-4 rounded-full border flex items-center justify-center",
                      isSelected
                        ? "border-primary bg-primary"
                        : "border-border/80"
                    )}
                  >
                    {isSelected && <span className="size-1.5 rounded-full bg-primary-foreground" />}
                  </span>
                  <span className="block text-xs font-bold text-foreground">{lvl.label}</span>
                </span>
                <span className="block text-xs text-muted-foreground">{lvl.detail}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
