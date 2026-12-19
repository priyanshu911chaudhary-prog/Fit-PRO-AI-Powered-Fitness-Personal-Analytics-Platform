import Image from "next/image";

const artwork = {
  stride: { width: 448, height: 605 },
  strength: { width: 302, height: 606 },
  stretch: { width: 600, height: 403 },
  fuel: { width: 344, height: 596 },
  walk: { width: 548, height: 620 },
};

export function JournalIllustration({ scene, className, sizes, priority = false }: {
  scene: keyof typeof artwork;
  className?: string;
  sizes: string;
  priority?: boolean;
}) {
  return <Image src={`/journal/${scene}.webp`} alt="" {...artwork[scene]} className={className} sizes={sizes} preload={priority} />;
}
