/** Four squares, the last one done: the app icon (8.2). */
export function AppIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 64 64" className={className}>
      <rect width="64" height="64" rx="16" className="fill-forest" />
      <rect x="14" y="14" width="16" height="16" rx="5" className="fill-deep-sage" />
      <rect x="34" y="14" width="16" height="16" rx="5" className="fill-sage" />
      <rect x="14" y="34" width="16" height="16" rx="5" className="fill-sage" />
      <rect x="34" y="34" width="16" height="16" rx="5" className="fill-lime" />
      <path d="m38 42.5 3 3 5.5-6" fill="none" className="stroke-forest" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
