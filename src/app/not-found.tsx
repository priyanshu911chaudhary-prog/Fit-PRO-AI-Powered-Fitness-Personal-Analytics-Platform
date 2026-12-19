import Link from "next/link";
import { JournalIllustration } from "@/components/brand/journal-illustration";
import { buttonVariants } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <section className="journal-recovery" aria-labelledby="recovery-title">
      <JournalIllustration scene="walk" sizes="(max-width: 700px) 75vw, 270px" priority />
      <div>
        <h1 id="recovery-title">Page not found</h1>
        <p>The page may have moved, or the link may be out of date.</p>
        <div className="journal-recovery-actions">
          <Link href="/" className={buttonVariants()}>Back to home</Link>
          <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>Go to dashboard</Link>
        </div>
      </div>
    </section>
  );
}
