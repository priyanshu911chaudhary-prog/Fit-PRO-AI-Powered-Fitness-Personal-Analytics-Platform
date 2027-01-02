import { Suspense } from "react";
import { OnboardingPageContent } from "@/features/onboarding/components/onboarding-page-content";

export default function OnboardingPage() {
  return (
    <div className="px-3 py-4 sm:p-6">
      <Suspense
        fallback={
          <div className="w-full max-w-3xl h-[620px] rounded-3xl bg-card/40 border border-border/40 animate-pulse mx-auto" />
        }
      >
        <OnboardingPageContent />
      </Suspense>
    </div>
  );
}
