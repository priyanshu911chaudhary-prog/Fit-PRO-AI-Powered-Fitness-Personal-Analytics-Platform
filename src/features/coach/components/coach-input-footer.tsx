import React from "react";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CardFooter } from "@/components/ui/card";
import { COACH_MESSAGE_LIMIT } from "../lib/constants";

interface CoachInputFooterProps {
  input: string;
  isStreaming: boolean;
  busy: boolean;
  onInputChange: (val: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSend: () => void;
}

export function CoachInputFooter({
  input,
  isStreaming,
  busy,
  onInputChange,
  onKeyDown,
  onSend,
}: CoachInputFooterProps) {
  return (
    <CardFooter className="shrink-0 flex-col items-stretch gap-0.5 border-t px-2.5 pt-2 pb-1 sm:px-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSend();
        }}
        className="flex items-end gap-2 w-full"
      >
        <Textarea
          id="coach-chat-input"
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label="Message your coach"
          aria-describedby={input.length >= COACH_MESSAGE_LIMIT - 100 ? "coach-input-limit" : undefined}
          placeholder="Ask about your training…"
          maxLength={COACH_MESSAGE_LIMIT}
          className="min-h-11 max-h-28 resize-none bg-background py-2 text-base!"
          rows={1}
        />

        <Button
          type="submit"
          id="coach-chat-send-btn"
          aria-label="Send message"
          disabled={!input.trim() || busy}
          className="size-11 shrink-0 rounded-xl"
        >
          {isStreaming ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
        </Button>
      </form>
      {input.length >= COACH_MESSAGE_LIMIT - 100 && (
        <span id="coach-input-limit" className="self-end text-xs text-muted-foreground">{input.length}/{COACH_MESSAGE_LIMIT}</span>
      )}
    </CardFooter>
  );
}
