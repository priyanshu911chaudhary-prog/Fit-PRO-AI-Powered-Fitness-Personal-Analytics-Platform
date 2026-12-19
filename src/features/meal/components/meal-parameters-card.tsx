"use client";

import { Utensils } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { MealTypeEnum } from "@/constants";
import { MEAL_ICONS } from "../lib/constants";

interface MealParametersCardProps {
  date: string;
  onDateChange: (date: string) => void;
  mealType: string;
  onMealTypeChange: (mealType: string) => void;
}

export function MealParametersCard({ date, onDateChange, mealType, onMealTypeChange }: MealParametersCardProps) {
  return (
    <div className="journal-catalog-fields journal-meal-fields">
      <div className="grid content-start gap-1.5">
        <Label htmlFor="date">Meal date</Label>
        <Input id="date" type="date" value={date} onChange={(e) => onDateChange(e.target.value)} required />
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-1.5 text-sm font-medium">Meal type</legend>
        <div className="flex flex-wrap gap-1.5">
          {Object.values(MealTypeEnum).map((type) => {
            const Icon = MEAL_ICONS[type] || Utensils;
            return (
              <button key={type} type="button" aria-pressed={mealType === type}
                className="journal-catalog-option capitalize" onClick={() => onMealTypeChange(type)}>
                <Icon size={15} aria-hidden="true" />{type}
              </button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
