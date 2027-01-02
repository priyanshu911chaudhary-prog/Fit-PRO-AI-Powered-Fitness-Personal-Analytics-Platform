// Adapted from Magic UI Bento Grid. See docs/engineering/landing-notices.md.
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import styles from "./product-showcase.module.css";

export function BentoGrid({ children }: { children: ReactNode }) {
  return <div className={styles.features} data-testid="feature-grid">{children}</div>;
}

interface BentoCardProps extends ComponentPropsWithoutRef<"article"> {
  name: string;
  label: string;
  Icon: LucideIcon;
  description: string;
  background: ReactNode;
}

export function BentoCard({ name, label, Icon, description, background, children, ...props }: BentoCardProps) {
  return (
    <article {...props}>
      <div className={styles.cardArt}>{background}</div>
      <div className={styles.cardCopy}>
        <span><Icon size={17} aria-hidden="true" />{label}</span>
        <h3>{name}</h3>
        <p>{description}</p>
        {children}
      </div>
    </article>
  );
}
