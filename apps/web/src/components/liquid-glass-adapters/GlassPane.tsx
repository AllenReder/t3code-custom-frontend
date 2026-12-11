import { createContext, use, type ComponentProps } from "react";

import { cn } from "~/lib/utils";

import { GlassCard } from "../liquid-glass/glass-card";
import { glassTuning } from "./glassTuning";

export const InsideGlassPane = createContext(false);

/** Whether a glass pane already surrounds this component, so a pane of its own would be glass on glass. */
export function useInsideGlassPane() {
  return use(InsideGlassPane);
}

/**
 * A pane of clear kit glass: the sidebar, the main content or the right panel. Pass the text
 * colour with `!`, as the kit sets its own. The kit's canvas overhangs the box, so never make a
 * pane a scroll container; clip an inner element. `glass={false}` and nested panes are a `div`.
 */
export function GlassPane({
  className,
  glass = true,
  children,
  ...props
}: ComponentProps<"div"> & { readonly glass?: boolean }) {
  const inside = useInsideGlassPane();
  if (!glass || inside) {
    return (
      <div className={className} {...props}>
        {children}
      </div>
    );
  }
  return (
    <InsideGlassPane value>
      <GlassCard
        {...glassTuning("panel")}
        className={cn("rounded-(--pane-radius)", className)}
        {...props}
      >
        {children}
      </GlassCard>
    </InsideGlassPane>
  );
}
