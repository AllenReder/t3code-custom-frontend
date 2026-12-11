import type { ComponentProps, CSSProperties } from "react";

import { GlassCard } from "../liquid-glass/glass-card";
import { SURFACE_CARD } from "../liquid-glass/glass-popup";
import { InsideGlassPane } from "./GlassPane";
import { glassTuning } from "./glassTuning";

// The card's CSS look, before its first frame and under data-glass-disabled, keeps following the
// Glass opacity setting as dialog-glass did.
const CSS_LOOK = {
  "--glass-card-tint": "var(--glass-sheet-tint)",
  "--glass-card-tint-dark": "var(--glass-sheet-tint)",
  "--glass-card-blur": "var(--glass-blur)",
} as CSSProperties;

/**
 * The pane of a dialog, a sheet, the command palette or the route modal: the kit's dialog glass
 * (the same as a popup's surface) and the deeper shadow that stands it off the page. A Base UI
 * popup renders itself as this. Pass the text colour with `!`, as the kit sets its own; the
 * corners come from a `rounded-*` class, and the pane is never a scroll container.
 */
export function GlassDialogSurface({
  children,
  className,
  style,
  ...props
}: ComponentProps<"div">) {
  return (
    <InsideGlassPane value>
      <GlassCard
        {...SURFACE_CARD}
        {...glassTuning("dialog")}
        className={className ?? ""}
        style={{ ...CSS_LOOK, ...style }}
        {...props}
      >
        <span
          aria-hidden
          className="dialog-shadow pointer-events-none absolute inset-0 -z-[3] rounded-[inherit]"
        />
        {children}
      </GlassCard>
    </InsideGlassPane>
  );
}
