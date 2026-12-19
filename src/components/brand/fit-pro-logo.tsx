import type { SVGProps } from "react";

interface FitProLogoProps extends SVGProps<SVGSVGElement> {
  size?: number;
  showBackground?: boolean;
}

export function FitProLogo({ size = 28, showBackground = false, ...props }: FitProLogoProps) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="fit-PRO logo" {...props}>
      <rect width="64" height="64" rx="17" fill={showBackground ? "#18254e" : "#2445bc"} />
      <path fill="#fff" d="M14 43V28c0-9 7-16 16-16h20l-5 8H30c-4 0-8 4-8 8v5h12c5 0 8-2 11-5l5 5c-4 5-9 8-16 8H22v10h-8z" />
      <path fill="#ffc0a4" d="M28 46h8v6h-8z" />
    </svg>
  );
}
