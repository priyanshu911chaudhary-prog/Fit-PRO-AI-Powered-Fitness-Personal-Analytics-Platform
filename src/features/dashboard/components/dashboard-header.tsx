import { JournalIllustration } from "@/components/brand/journal-illustration";
import Link from "next/link";
import { ArrowUpRight, Bot } from "lucide-react";
import { UserGenderEnum, type UserGender } from "@/constants";

const heroScenes = {
  [UserGenderEnum.FEMALE]: "stride",
  [UserGenderEnum.MALE]: "strength",
  [UserGenderEnum.OTHER]: "walk",
} as const;

export function DashboardHeader({ greeting, userName, streak, profileGender }: {
  greeting: string;
  userName?: string;
  streak: number;
  profileGender?: UserGender;
}) {
  const scene = heroScenes[profileGender ?? UserGenderEnum.OTHER] ?? "walk";
  return (
    <header className="journal-hero">
      <div className="journal-hero-copy">
        <h1>{greeting},<br />{userName || "athlete"}.</h1>
        <p>{streak > 0 ? `Workout streak of ${streak} ${streak === 1 ? "day" : "days"}.` : "Pick an activity to add to your journal today."}</p>
        <div className="journal-hero-actions">
          <Link href="/workout" className="journal-cta">Log a workout <ArrowUpRight size={16} /></Link>
          <Link href="/coach" className="journal-cta journal-coach-cta"><Bot size={17} aria-hidden="true" />Ask AI Coach</Link>
        </div>
      </div>
      <div className="journal-hero-art"><JournalIllustration scene={scene} sizes="(max-width: 700px) 36vw, 320px" priority /></div>
    </header>
  );
}
