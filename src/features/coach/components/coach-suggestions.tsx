import React from "react";
import { PROMPT_SUGGESTIONS } from "../lib/constants";

interface CoachSuggestionsProps {
  isStreaming: boolean;
  onSelectSuggestion: (query: string) => void;
}

export function CoachSuggestions({ isStreaming, onSelectSuggestion }: CoachSuggestionsProps) {
  return (
    <div className="flex flex-wrap gap-2 text-sm" role="group" aria-label="Starter prompts">
      {PROMPT_SUGGESTIONS.map((s) => {
        const IconComp = s.icon;
        return (
          <button
            key={s.label}
            type="button"
            disabled={isStreaming}
            onClick={() => onSelectSuggestion(s.query)}
            className="flex min-h-11 items-center gap-1.5 rounded-xl border bg-card px-3 text-foreground hover:bg-accent"
          >
            <IconComp className="size-3 text-emerald-700 dark:text-emerald-400" />
            <span>{s.label}</span>
          </button>
        );
      })}
    </div>
  );
}
