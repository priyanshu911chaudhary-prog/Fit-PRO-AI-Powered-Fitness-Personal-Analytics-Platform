import { Activity, Dumbbell, Utensils, Zap } from "lucide-react";
import type { ChatMessage, PromptSuggestion } from "../types";

export const LOCAL_STORAGE_ACTIVE_CHAT_KEY = "fitpro_active_coach_chat_id";
export const COACH_MESSAGE_LIMIT = 2000;

export const DEFAULT_WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "What are you working on today? Ask for help planning a workout, finding meal ideas, or reviewing your progress.",
  timestamp: "",
};

export const PROMPT_SUGGESTIONS: PromptSuggestion[] = [
  {
    label: "Build strength",
    query: "How can I increase pull-up strength safely without shoulder impingement?",
    icon: Dumbbell,
  },
  {
    label: "Find a meal",
    query: "Suggest a high-protein post-workout vegetarian meal under 650 kcal",
    icon: Utensils,
  },
  {
    label: "Plan rest days",
    query: "How should I structure my rest days between heavy hypertrophy sessions?",
    icon: Activity,
  },
  {
    label: "Plan hydration",
    query: "Tips for optimizing cellular hydration and electrolytes during intense cardio",
    icon: Zap,
  },
];
