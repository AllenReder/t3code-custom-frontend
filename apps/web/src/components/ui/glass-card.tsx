import {
  GlassCard as KitGlassCard,
  type GlassCardProps,
} from "~/components/liquid-glass/glass-card";

// The kit's dark glass draws a white line inside its rim at 45%, which reads as a hard edge on
// t3code's dark surfaces. Every card here takes this one value; a card's own `optics` still wins.
const DARK_RIM_ALPHA = 0.15;

/** The liquid glass card for app code: the kit's GlassCard with t3code's dark rim. */
export function GlassCard({ optics, ...props }: GlassCardProps) {
  return (
    <KitGlassCard
      optics={{ ...optics, dark: { borderAlpha: DARK_RIM_ALPHA, ...optics?.dark } }}
      {...props}
    />
  );
}
