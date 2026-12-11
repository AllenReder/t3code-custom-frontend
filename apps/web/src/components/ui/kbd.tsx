import type * as React from "react";

import { cn } from "~/lib/utils";
import { glassFeedbackSize } from "../liquid-glass-adapters/glassFeedbackSizes";
import { STILL_GLASS_HOST, TintedGlass } from "../liquid-glass-adapters/glassStill";

function Kbd({
  className,
  variant = "default",
  children,
  ...props
}: React.ComponentProps<"kbd"> & {
  /** `outline` draws a physical key, so the hint stays distinct inside surrounding text. */
  variant?: "default" | "outline";
}) {
  return (
    <kbd
      className={cn(
        "pointer-events-none inline-flex select-none items-center justify-center gap-1 font-medium font-sans text-[color-mix(in_srgb,var(--muted-foreground)_70%,var(--foreground))] [&_svg:not([class*='size-'])]:size-3",
        glassFeedbackSize.kbd,
        variant === "outline"
          ? "border border-b-2 border-foreground/15 bg-background px-1.5"
          : "bg-[color-mix(in_srgb,var(--foreground)_7%,var(--background))]",
        className,
      )}
      data-slot="kbd"
      {...STILL_GLASS_HOST}
      {...props}
    >
      <TintedGlass />
      {children}
    </kbd>
  );
}

function KbdGroup({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn("inline-flex items-center gap-1", className)}
      data-slot="kbd-group"
      {...props}
    />
  );
}

export { Kbd, KbdGroup };
