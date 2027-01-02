"use client";

import { useEffect, useRef } from "react";
import styles from "./setup.module.css";
import { useOnboardingWizard } from "../hooks/use-onboarding-wizard";
import { OnboardingHeader } from "./onboarding-header";
import { OnboardingTelemetryHud } from "./onboarding-telemetry-hud";
import { StepBiometrics } from "./step-biometrics";
import { StepGoals } from "./step-goals";
import { StepEquipment } from "./step-equipment";
import { StepCalibration } from "./step-calibration";
import { OnboardingFooter } from "./onboarding-footer";

export function OnboardingPageContent() {
  const {
    step,
    direction,
    isSubmitting,
    gender,
    setGender,
    dob,
    setDob,
    height,
    setHeight,
    weight,
    setWeight,
    fitnessGoal,
    setFitnessGoal,
    activityLevel,
    setActivityLevel,
    dietaryPreference,
    setDietaryPreference,
    experienceLevel,
    setExperienceLevel,
    equipmentAvailable,
    toggleEquipment,
    age,
    bmiInfo,
    bmr,
    tdee,
    goToStep,
    handleSubmit,
  } = useOnboardingWizard();

  const panel = useRef<HTMLDivElement>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    panel.current?.querySelector("h2")?.focus();
    panel.current?.closest("section")?.scrollIntoView({ block: "start" });
  }, [step]);

  return (
    <section className={styles.setup} aria-labelledby="setup-heading">
      <OnboardingHeader step={step} />
      <OnboardingTelemetryHud bmiInfo={bmiInfo} bmr={bmr} tdee={tdee} />
      <div className={styles.content}>
        <div key={step} ref={panel} className={styles.step} data-direction={direction}>
          {step === 1 && (
            <StepBiometrics
              gender={gender}
              setGender={setGender}
              dob={dob}
              setDob={setDob}
              age={age}
              height={height}
              setHeight={setHeight}
              weight={weight}
              setWeight={setWeight}
            />
          )}

          {step === 2 && (
            <StepGoals
              fitnessGoal={fitnessGoal}
              setFitnessGoal={setFitnessGoal}
              activityLevel={activityLevel}
              setActivityLevel={setActivityLevel}
            />
          )}

          {step === 3 && (
            <StepEquipment
              experienceLevel={experienceLevel}
              setExperienceLevel={setExperienceLevel}
              equipmentAvailable={equipmentAvailable}
              toggleEquipment={toggleEquipment}
              dietaryPreference={dietaryPreference}
              setDietaryPreference={setDietaryPreference}
            />
          )}

          {step === 4 && (
            <StepCalibration
              age={age}
              gender={gender}
              height={height}
              weight={weight}
              fitnessGoal={fitnessGoal}
              activityLevel={activityLevel}
              dietaryPreference={dietaryPreference}
              equipmentAvailable={equipmentAvailable}
              tdee={tdee}
            />
          )}
        </div>

        <OnboardingFooter
          step={step}
          isSubmitting={isSubmitting}
          onBack={() => goToStep(step - 1)}
          onNext={() => goToStep(step + 1)}
          onSubmit={handleSubmit}
        />
      </div>
    </section>
  );
}
