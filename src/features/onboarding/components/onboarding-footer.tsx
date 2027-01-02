"use client";

import styles from "./setup.module.css";
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface OnboardingFooterProps {
  step: number;
  isSubmitting: boolean;
  onBack: () => void;
  onNext: () => void;
  onSubmit: () => void;
}

export function OnboardingFooter({
  step,
  isSubmitting,
  onBack,
  onNext,
  onSubmit,
}: OnboardingFooterProps) {
  return (
    <div className={styles.actions}>
      {step > 1 ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBack}
          disabled={isSubmitting}
          className="border-border/80 text-xs font-semibold cursor-pointer"
        >
          <ArrowLeft className="size-3.5 mr-1.5" />
          Back
        </Button>
      ) : (
        <div />
      )}

      {step < 4 ? (
        <Button
          type="button"
          size="sm"
          onClick={onNext}
          className="font-semibold"
        >
          Continue
          <ArrowRight className="size-3.5 ml-1.5" />
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          disabled={isSubmitting}
          onClick={onSubmit}
          className="font-semibold"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="size-4 mr-2 animate-spin" />
              Saving profile…
            </>
          ) : (
            <>
              Launch Athlete Dashboard
              <CheckCircle2 className="size-4 ml-2" />
            </>
          )}
        </Button>
      )}
    </div>
  );
}
