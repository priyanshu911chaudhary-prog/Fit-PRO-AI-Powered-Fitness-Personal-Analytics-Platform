"use client";

import { useTransition } from "react";
import Link from "next/link";
import { JournalIllustration } from "@/components/brand/journal-illustration";
import { Button, buttonVariants } from "@/components/ui/button";

export default function GlobalErrorPage({ retry }: { retry: () => void }) {
  const [pending, startTransition] = useTransition();

  return (
    <section role="alert" className="journal-recovery" aria-labelledby="recovery-title">
      <JournalIllustration scene="stretch" sizes="(max-width: 700px) 75vw, 320px" />
      <div>
        <h1 id="recovery-title">Something went wrong</h1>
        <p>Try loading this page again or go back to Fit-PRO.</p>
        <div className="journal-recovery-actions">
          <Button disabled={pending} onClick={() => startTransition(retry)}>{pending ? "Retrying…" : "Try again"}</Button>
          <Link href="/" className={buttonVariants({ variant: "outline" })}>Back to home</Link>
        </div>
      </div>
    </section>
  );
}
