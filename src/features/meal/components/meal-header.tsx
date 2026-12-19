import { PageHeading } from "@/components/page-heading";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { JournalIllustration } from "@/components/brand/journal-illustration";

export function MealHeader({ historyCount }: { historyCount: number }) {
  return (
    <div className="journal-workout-heading journal-meal-heading">
      <JournalIllustration scene="fuel" sizes="110px" />
      <PageHeading title="Meals" description="Build a plate and review your daily nutrition.">
      <TabsList aria-label="Meals views">
        <TabsTrigger value="log">Log meal</TabsTrigger>
        <TabsTrigger value="history">History ({historyCount})</TabsTrigger>
      </TabsList>
      </PageHeading>
    </div>
  );
}
