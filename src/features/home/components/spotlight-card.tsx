// Adapted from React Bits SpotlightCard. See docs/engineering/landing-notices.md.
import type { ReactNode } from "react";

export function SpotlightCard({ children }: { children: ReactNode }) {
  return (
    <div data-slot="spotlight" aria-hidden="true" data-testid="coach-spotlight">
      {children}
    </div>
  );
}
