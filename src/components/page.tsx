import type { ReactNode } from "react";

/** The title and content width of a signed-in page (7.1). */
export function Page({ title, wide = false, children }: { title: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`mx-auto max-w-160 ${wide ? "lg:max-w-240" : "lg:max-w-190"}`}>
      <h1 className="text-title font-bold tracking-tight">{title}</h1>
      <div className="mt-6">{children}</div>
    </div>
  );
}
