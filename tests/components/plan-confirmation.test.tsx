// @vitest-environment happy-dom
import { render, fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { PlansHeader } from "@/features/plans/components/plans-header";

it("requires confirmation before generating and activating a replacement", () => {
  const generate = vi.fn();
  vi.stubGlobal("confirm", vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true));
  try {
    render(<PlansHeader planType="workout" isGeneratingWorkout={false} isGeneratingMeal={false}
      onGenerateWorkout={generate} onGenerateMeal={vi.fn()} />);
    const button = screen.getByRole("button", {name: "Generate workout plan"});
    fireEvent.click(button);
    expect(generate).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(generate).toHaveBeenCalledTimes(1);
  } finally { vi.unstubAllGlobals(); }
});
