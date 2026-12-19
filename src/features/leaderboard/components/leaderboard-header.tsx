import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

interface LeaderboardHeaderProps {
  period: "current" | "previous";
  onPeriodChange: (p: "current" | "previous") => void;
  weekStart?: string;
  weekEnd?: string;
  isFinalized?: boolean;
  onOpenSettings?: React.MouseEventHandler<HTMLButtonElement>;
  settingsOpen: boolean;
}

export function LeaderboardHeader({
  period,
  onPeriodChange,
  weekStart,
  weekEnd,
  isFinalized,
  onOpenSettings,
  settingsOpen,
}: LeaderboardHeaderProps) {
  const start = weekStart && new Date(`${weekStart}T00:00:00Z`);
  const end = weekEnd && new Date(`${weekEnd}T00:00:00Z`);
  if (end) end.setUTCDate(end.getUTCDate() - 1);

  return <PageHeading title="Weekly leaderboard" description={start && end ? `${dateFormat.formatRange(start, end)} (IST)${isFinalized ? " · Final" : ""}` : undefined}>
    <div className="flex flex-wrap items-center gap-2">
      <div className="journal-segments" role="group" aria-label="Leaderboard week">
        <Button size="sm" variant={period === "current" ? "default" : "ghost"} aria-pressed={period === "current"} onClick={() => onPeriodChange("current")}>This week</Button>
        <Button size="sm" variant={period === "previous" ? "default" : "ghost"} aria-pressed={period === "previous"} onClick={() => onPeriodChange("previous")}>Last week</Button>
      </div>
      {onOpenSettings && (
        <Button size="sm" variant="outline" aria-expanded={settingsOpen} aria-controls="leaderboard-settings" onClick={onOpenSettings}>
          Settings &amp; goals
        </Button>
      )}
    </div>
  </PageHeading>;
}
