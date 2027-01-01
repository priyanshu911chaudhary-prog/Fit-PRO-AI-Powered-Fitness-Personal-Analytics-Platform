import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VESSELS } from "../lib/constants";
import type { HydrationStats } from "../lib/calculations";

interface WaterIntakeFormProps {
  stats: HydrationStats;
  isSubmitting: boolean;
  hasLogs: boolean;
  customAmount: number;
  validation: string;
  onCustomAmountChange: (amount: number) => void;
  onAddWater: (amount: number) => void;
  onUndoLast: () => void;
}

export function WaterIntakeForm({
  stats,
  isSubmitting,
  hasLogs,
  customAmount,
  validation,
  onCustomAmountChange,
  onAddWater,
  onUndoLast,
}: WaterIntakeFormProps) {
  const { total, target, percentage, remaining } = stats;
  return (
    <Card>
      <CardContent className="grid items-center gap-8 py-3 md:grid-cols-2">
        <div className="journal-hydration">
          <div
            className="journal-hydration-ring"
            aria-label="Daily hydration goal"
            role="progressbar"
            aria-valuenow={percentage}
            style={{ background: `conic-gradient(var(--primary) ${percentage}%, var(--card) 0)` }}
          >
            <span>{percentage}%</span>
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold">Today’s water</h2>
            <div>
              <span
                data-testid="water-total"
                aria-live="polite"
                className="text-4xl font-semibold tracking-tight"
              >
                {total}
              </span>
              <span className="ml-2 text-muted-foreground">/ {target} ml</span>
            </div>
            <p className="text-sm text-muted-foreground">
              {remaining ? remaining + " ml to your goal" : "Daily goal reached"}
            </p>
          </div>
        </div>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {VESSELS.map(({ amount }) => (
              <Button
                key={amount}
                variant="outline"
                disabled={isSubmitting}
                onClick={() => onAddWater(amount)}
              >
                +{amount} ml
              </Button>
            ))}
          </div>
          <form
            className="space-y-2"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              onAddWater(customAmount);
            }}
          >
            <Label htmlFor="custom-water">Custom amount (ml)</Label>
            <div className="flex flex-wrap gap-2">
              <Input
                id="custom-water"
                className="min-w-20 flex-1"
                type="number"
                min={1}
                max={5000}
                step={1}
                required
                aria-invalid={Boolean(validation)}
                aria-describedby={validation ? "amount-error" : undefined}
                placeholder="Amount (ml)"
                value={customAmount || ""}
                onChange={(event) => onCustomAmountChange(Number(event.target.value))}
              />
              <Button id="water-add-btn" disabled={isSubmitting} type="submit">
                Add water
              </Button>
              <Button
                id="water-undo-btn"
                type="button"
                variant="ghost"
                disabled={isSubmitting || !hasLogs}
                onClick={onUndoLast}
              >
                Undo
              </Button>
            </div>
            {validation && (
              <p id="amount-error" role="alert" className="text-sm text-destructive">
                {validation}
              </p>
            )}
          </form>
        </div>
      </CardContent>
    </Card>
  );
}
