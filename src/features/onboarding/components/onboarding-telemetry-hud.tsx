import styles from "./setup.module.css";

interface OnboardingTelemetryHudProps {
  bmiInfo: { bmi: number; category: string };
  bmr: number;
  tdee: number;
}

export function OnboardingTelemetryHud({ bmiInfo, bmr, tdee }: OnboardingTelemetryHudProps) {
  return (
    <dl className={styles.metrics} aria-label="Estimates based on your profile">
      <div><dt>BMI</dt><dd>{bmiInfo.bmi}<span>{bmiInfo.category}</span></dd></div>
      <div><dt>Resting BMR</dt><dd>{bmr}<span>kcal / day</span></dd></div>
      <div><dt>Est. TDEE</dt><dd>{tdee}<span>kcal / day</span></dd></div>
    </dl>
  );
}
