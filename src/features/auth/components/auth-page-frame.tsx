import styles from "./access.module.css";
import { JournalIllustration } from "@/components/brand/journal-illustration";
import type { ReactNode } from "react";

export function AuthPageFrame({ children }: { children: ReactNode }) {
  return (
    <div className={styles.frame}>
      <div className={styles.art} aria-hidden="true">
        <JournalIllustration scene="walk" sizes="(max-width: 740px) 1px, min(37vw, 370px)" />
      </div>
      {children}
    </div>
  );
}
