import type { ReactNode } from "react";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-6 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

export function DayIcon() {
  return (
    <Icon>
      <rect x="4" y="4" width="16" height="16" rx="5" />
      <path d="m8.5 12.2 2.5 2.5 4.5-5" />
    </Icon>
  );
}

export function GoalsIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
    </Icon>
  );
}

const FADED = [1, 3, 8]; // the lighter squares in the design
export function CalendarIcon() {
  return (
    <Icon>
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} x={4 + (i % 3) * 6} y={4 + Math.floor(i / 3) * 6} width="4.5" height="4.5" rx="1.2" fill="currentColor" stroke="none" opacity={FADED.includes(i) ? 0.5 : 1} />
      ))}
    </Icon>
  );
}

export function StatsIcon() {
  return (
    <Icon>
      <path d="M6 18.5v-4M12 18.5v-8M18 18.5v-13" strokeWidth={4} />
    </Icon>
  );
}
