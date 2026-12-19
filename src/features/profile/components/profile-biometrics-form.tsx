"use client";

import { Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  UserGoalEnum,
  UserActivityLevelEnum,
  UserDietaryPreferenceEnum,
  EquipmentEnum,
  ExperienceLevelEnum,
} from "@/constants";
import { formatDob } from "../lib/formatters";
import type { ProfileData, ProfileMetrics } from "../types";

interface ProfileBiometricsFormProps {
  profile: ProfileData | null;
  metrics: ProfileMetrics | null;
  height: number;
  setHeight: (val: number) => void;
  weight: number;
  setWeight: (val: number) => void;
  fitnessGoal: string;
  setFitnessGoal: (val: string) => void;
  activityLevel: string;
  setActivityLevel: (val: string) => void;
  experienceLevel: string;
  setExperienceLevel: (val: string) => void;
  dietaryPreference: string;
  setDietaryPreference: (val: string) => void;
  equipmentAvailable: string[];
  toggleEquipment: (eq: string) => void;
  isSaving: boolean;
  onSave: (e: React.FormEvent) => void;
}

export function ProfileBiometricsForm({
  profile, metrics, height, setHeight, weight, setWeight, fitnessGoal, setFitnessGoal,
  activityLevel, setActivityLevel, experienceLevel, setExperienceLevel, dietaryPreference,
  setDietaryPreference, equipmentAvailable, toggleEquipment, isSaving, onSave,
}: ProfileBiometricsFormProps) {
  const preferences = [
    { id: "fitness-goal", label: "Fitness goal", value: fitnessGoal, onChange: setFitnessGoal, options: Object.values(UserGoalEnum) },
    { id: "activity-level", label: "Activity level", value: activityLevel, onChange: setActivityLevel, options: Object.values(UserActivityLevelEnum) },
    { id: "experience", label: "Experience", value: experienceLevel, onChange: setExperienceLevel, options: Object.values(ExperienceLevelEnum) },
    { id: "dietary-preference", label: "Dietary preference", value: dietaryPreference, onChange: setDietaryPreference, options: Object.values(UserDietaryPreferenceEnum) },
  ];

  return (
    <form onSubmit={onSave}>
      <Card className="gap-3">
        <CardHeader>
          <h2 className="text-base font-bold tracking-tight">Measurements and preferences</h2>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="height">Height (cm)</Label>
              <Input id="height" type="number" min={50} max={250} value={height}
                onChange={(e) => setHeight(Number(e.target.value))} required />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="weight">Body weight (kg)</Label>
              <Input id="weight" type="number" min={20} max={300} value={weight}
                onChange={(e) => setWeight(Number(e.target.value))} required />
            </div>
          </div>

          <fieldset className="min-w-0 border-t border-border pt-3">
            <legend className="pe-2 text-sm font-semibold">Training and nutrition</legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {preferences.map(({ id, label, value, onChange, options }) => (
                <div key={id} className="grid min-w-0 gap-1.5">
                  <Label htmlFor={id}>{label}</Label>
                  <select id={id} value={value} onChange={(e) => onChange(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm capitalize">
                    {options.map((option) => <option key={option} value={option}>{option.replaceAll("_", " ")}</option>)}
                  </select>
                </div>
              ))}
            </div>
          </fieldset>

          <details className="border-t border-border pt-3">
            <summary className="w-fit cursor-pointer text-sm font-semibold">
              Available equipment <span className="ms-1 text-xs font-medium text-muted-foreground">({equipmentAvailable.length} selected)</span>
            </summary>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Available equipment">
              {Object.values(EquipmentEnum).map((item) => (
                <button key={item} type="button" aria-pressed={equipmentAvailable.includes(item)}
                  className="journal-catalog-option capitalize" onClick={() => toggleEquipment(item)}>
                  {item.replaceAll("_", " ")}
                </button>
              ))}
            </div>
          </details>

          {profile && (
            <details className="border-t border-border pt-3">
              <summary className="w-fit cursor-pointer text-sm font-semibold">Personal details</summary>
              <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <div><dt className="text-muted-foreground">Biological sex</dt><dd className="capitalize">{profile.gender}</dd></div>
                <div><dt className="text-muted-foreground">Date of birth</dt><dd>{formatDob(profile.dob)}</dd></div>
                <div><dt className="text-muted-foreground">Age</dt><dd>{profile.age || metrics?.age || "—"}</dd></div>
              </dl>
            </details>
          )}

          <div className="flex justify-end">
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {isSaving ? "Saving…" : "Save profile"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
