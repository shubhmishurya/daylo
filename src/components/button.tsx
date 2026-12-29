import type { ComponentProps } from "react";

type Props = ComponentProps<"button"> & { variant?: "filled" | "outlined"; pending?: boolean };

/** One filled button per screen; the others are outlined (8.4). */
export function Button({ variant = "filled", pending = false, disabled, className = "", children, ...props }: Props) {
  const look = variant === "filled" ? "bg-forest text-white" : "border-2 border-forest bg-white text-forest";
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-control px-5 font-semibold disabled:opacity-60 ${look} ${className}`}
    >
      {pending && <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}
