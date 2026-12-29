import type { ReactNode } from "react";

type Props = { title: string; wide?: boolean; action?: ReactNode; children: ReactNode };

/** The title and content width of a signed-in page (7.1). */
export function Page({ title, wide = false, action, children }: Props) {
  return (
    <div className={`mx-auto max-w-160 ${wide ? "lg:max-w-240" : "lg:max-w-190"}`}>
      <div className="flex min-h-12 items-center justify-between gap-4">
        <h1 className="text-title font-bold tracking-tight">{title}</h1>
        {action}
      </div>
      <div className="mt-6">{children}</div>
    </div>
  );
}
