// @vitest-environment happy-dom
import { render, fireEvent, screen, cleanup } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { BiometricProgressionCard } from "@/features/dashboard/components/biometric-progression-card";
import ErrorPage from "@/app/error";

afterEach(cleanup);

it("offers a keyboard-accessible readings table alongside the selected chart", () => {
  const props = {
    filteredChartData: [{ date: "2026-12-21", weight: 65, bmi: 23 }],
    onChartMetricChange: vi.fn(),
    timeRange: "all" as const,
    onTimeRangeChange: vi.fn(),
    metricDelta: null,
  };
  const { rerender } = render(<BiometricProgressionCard {...props} chartMetric="weight" />);
  fireEvent.click(screen.getByText("View measurement data"));
  expect(screen.getByRole("table", { name: "Weight (kg)" }).textContent).toContain("65");
  rerender(<BiometricProgressionCard {...props} chartMetric="bmi" />);
  expect(screen.getByRole("table", { name: "BMI" }).textContent).toContain("23");
});

it("announces a sanitized route error and retries through Next", () => {
  const retry = vi.fn();
  const props = { error: new Error("private detail"), reset: vi.fn(), retry };
  render(<ErrorPage {...props} />);
  expect(screen.getByRole("alert").textContent).not.toContain("private detail");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledOnce();
});
