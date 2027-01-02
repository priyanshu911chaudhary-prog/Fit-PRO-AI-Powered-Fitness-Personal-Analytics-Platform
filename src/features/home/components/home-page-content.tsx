import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, CalendarDays, Bot, Droplet, Dumbbell, Utensils } from "lucide-react";
import { FitProLogo } from "@/components/brand/fit-pro-logo";
import { BentoGrid, BentoCard } from "./bento-grid";
import { SpotlightCard } from "./spotlight-card";
import styles from "./product-showcase.module.css";

const tracks = [
  { name: "Workouts", result: "3 / 4", max: 4, value: 3, icon: Dumbbell },
  { name: "Protein", result: "96 / 120 g", max: 120, value: 96, icon: Utensils },
  { name: "Water", result: "1.8 / 2.5 L", max: 2.5, value: 1.8, icon: Droplet },
];

const features = [
  { title: "Build the next set.", label: "Workout log", detail: "Find a movement in the exercise catalog, then record sets, reps, and weights as you train.", image: "strength", width: 302, height: 606, color: styles.blue, Icon: Dumbbell },
  { title: "See what’s on your plate.", label: "Food and water", detail: "Build meals from the food catalog, check your macros, and log water in a tap.", image: "fuel", width: 344, height: 596, color: styles.peach, Icon: Utensils },
];

export function HomePageContent() {
  return (
    <div className={styles.showcase}>
      <section className={styles.hero} aria-labelledby="showcase-heading">
        <div className={styles.copy}>
          <h1 id="showcase-heading">Your training.<br /><span>In focus.</span></h1>
          <p>Log what you do today. See how your workouts, meals, and water add up by the end of the week.</p>
          <div className={styles.actions}>
            <Link href="/register" className={styles.primary}>Start your journal <ArrowUpRight size={18} aria-hidden="true" /></Link>
            <a href="#inside-fitpro" className={styles.secondary}>See how it works <ArrowDown size={16} aria-hidden="true" /></a>
          </div>
        </div>

        <div className={styles.stage}>
          <div className={styles.orbit} aria-hidden="true" />
          <div className={styles.product} aria-label="Example Fit-PRO weekly review">
            <div className={styles.productBar}><FitProLogo size={21} /> <strong>fit-PRO</strong><span>Sample data</span></div>
            <div className={styles.productContent}>
              <div className={styles.productHeading}>
                <CalendarDays size={18} aria-hidden="true" />
                <div><strong>Weekly progress</strong><span>Your logs vs. your targets</span></div>
              </div>
              <ul className={styles.trackList}>
                {tracks.map(({ name, result, value, max, icon: Icon }) => (
                  <li key={name}>
                    <div><Icon size={14} aria-hidden="true" /><span>{name}</span><strong>{result}</strong></div>
                    <progress aria-label={name} value={value} max={max} />
                  </li>
                ))}
              </ul>
              <p className={styles.tip}><strong>One thing to try</strong> Plan your fourth workout for a day you already have free.</p>
            </div>
          </div>
          <Image className={styles.runner} src="/journal/stride.webp" alt="" width={448} height={605} sizes="(max-width: 700px) 43vw, 330px" preload />
        </div>
      </section>

      <section id="inside-fitpro" className={styles.inside} aria-labelledby="inside-heading">
        <h2 id="inside-heading">See what you can track</h2>
        <BentoGrid>
          {features.map(({ title, label, detail, image, width, height, color, Icon }) => (
            <BentoCard
              key={image}
              name={title}
              label={label}
              Icon={Icon}
              description={detail}
              className={color}
              background={<Image src={`/journal/${image}.webp`} alt="" width={width} height={height} sizes="(max-width: 740px) 34vw, 210px" />}
            />
          ))}
          <BentoCard
            name="Make a plan that fits the day."
            label="AI Coach"
            Icon={Bot}
            description="Ask for a workout that fits your time and equipment, or get meal ideas based on your preferences."
            className={styles.coach}
            background={<SpotlightCard><Image src="/journal/stretch.webp" alt="" width={600} height={403} sizes="(max-width: 740px) 82vw, 460px" /></SpotlightCard>}
          >
            <Link href="/register" className={styles.primary}>Get started <ArrowUpRight size={16} aria-hidden="true" /></Link>
          </BentoCard>
        </BentoGrid>
      </section>

      <footer className={styles.footer}>
        <span><FitProLogo size={23} /> <strong>fit-PRO</strong></span>
        <Link href="/login">Sign in to your journal <ArrowUpRight size={15} aria-hidden="true" /></Link>
      </footer>
    </div>
  );
}
