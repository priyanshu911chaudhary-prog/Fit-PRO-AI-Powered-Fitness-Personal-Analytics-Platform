import { PageHeading } from "@/components/page-heading";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { JournalIllustration } from "@/components/brand/journal-illustration";

export function WorkoutHeader({ historyCount }: { historyCount: number }) {
  return (
    <div className="journal-workout-heading">
      <JournalIllustration scene="strength" sizes="130px" />
      <PageHeading title="Workouts" description="Record your exercises and revisit past sessions.">
        <TabsList aria-label="Workouts views">
          <TabsTrigger value="log">Log session</TabsTrigger>
          <TabsTrigger value="history">History ({historyCount})</TabsTrigger>
        </TabsList>
      </PageHeading>
    </div>
  );
}
