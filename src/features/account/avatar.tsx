"use client";

import Link from "next/link";
import { useProfile } from "./use-profile";

/** Opens Settings on phones. Desktop has a link in the sidebar. */
export function Avatar() {
  const { data } = useProfile();
  if (!data) return null;
  return (
    <Link href="/settings" aria-label="Settings" className="grid size-11 place-items-center rounded-full bg-lime text-section font-bold lg:hidden">
      {[...data.displayName][0].toUpperCase()}
    </Link>
  );
}
