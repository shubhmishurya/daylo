"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarIcon, DayIcon, GoalsIcon, StatsIcon } from "./icons";

const TABS = [
  { href: "/", label: "My Day", section: "/day", Icon: DayIcon },
  { href: "/goals", label: "Goals", section: "/goals", Icon: GoalsIcon },
  { href: "/calendar", label: "Calendar", section: "/calendar", Icon: CalendarIcon },
  { href: "/stats", label: "Stats", section: "/stats", Icon: StatsIcon },
];

/** A floating bar below 1024 px, and a sidebar from there up (7.1). */
export function Navigation() {
  const pathname = usePathname();
  const isIn = (section: string) => pathname === section || pathname.startsWith(`${section}/`);

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-10 mx-auto max-w-160 rounded-full bg-white p-1.5 shadow-lg shadow-forest/15 lg:inset-x-auto lg:inset-y-0 lg:left-0 lg:flex lg:w-56 lg:flex-col lg:overflow-y-auto lg:rounded-none lg:bg-forest lg:p-5 lg:shadow-none lg:[--focus:var(--color-lime)]"
    >
      <p className="hidden px-1 pb-8 text-title font-bold tracking-tighter text-white lg:block">daylo.</p>
      <ul className="grid grid-cols-4 gap-1 lg:grid-cols-1 lg:gap-3">
        {TABS.map(({ href, label, section, Icon }) => {
          const active = pathname === href || isIn(section);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  if (pathname === href) window.scrollTo({ top: 0 });
                }}
                className={`flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-full text-small font-semibold lg:min-h-12 lg:flex-row lg:justify-start lg:gap-4 lg:rounded-control lg:px-5 lg:text-body ${
                  active ? "bg-forest text-white lg:bg-lime lg:text-forest" : "text-muted lg:text-pale-sage"
                }`}
              >
                <Icon />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
      <Link
        href="/settings"
        aria-current={isIn("/settings") ? "page" : undefined}
        className={`mt-auto hidden min-h-12 items-center rounded-control px-5 font-semibold lg:flex ${
          isIn("/settings") ? "bg-lime text-forest" : "text-pale-sage"
        }`}
      >
        Settings
      </Link>
    </nav>
  );
}
