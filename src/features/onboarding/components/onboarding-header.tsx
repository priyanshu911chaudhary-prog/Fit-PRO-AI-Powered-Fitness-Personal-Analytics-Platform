import { Progress } from "@/components/ui/progress";
import styles from "./setup.module.css";

const stages = ["Measurements", "Goals", "Preferences", "Review"];

export function OnboardingHeader({ step }: { step: number }) {
  return (
    <header className={styles.header}>
      <h1 id="setup-heading">Set up your journal</h1>
      <div aria-live="polite" className={styles.stage}>
        <span>Step {step} of 4</span>
        <strong>{stages[step - 1]}</strong>
      </div>
      <Progress value={step * 25} aria-label="Profile setup progress" />
    </header>
  );
}
