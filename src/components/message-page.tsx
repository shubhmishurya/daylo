import type { ReactNode } from "react";

/** A whole screen with one message, used when nothing else can be shown. */
export function MessagePage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="mx-auto max-w-160 px-4 py-16">
      <h1 className="text-title font-bold tracking-tight">{title}</h1>
      <div className="mt-6">{children}</div>
    </main>
  );
}
