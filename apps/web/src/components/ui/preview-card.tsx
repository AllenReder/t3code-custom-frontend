import { PreviewCard as PreviewCardPrimitive } from "@base-ui/react/preview-card";

import { GlassCard } from "~/components/liquid-glass/glass-card";
import { cn } from "~/lib/utils";
import { usePortalContainer } from "./portal-container";

const PreviewCard = PreviewCardPrimitive.Root;

function PreviewCardTrigger(props: PreviewCardPrimitive.Trigger.Props) {
  return <PreviewCardPrimitive.Trigger data-slot="preview-card-trigger" {...props} />;
}

function PreviewCardPopup({
  className,
  align = "start",
  side = "top",
  sideOffset = 6,
  variant = "default",
  ...props
}: PreviewCardPrimitive.Popup.Props & {
  align?: PreviewCardPrimitive.Positioner.Props["align"];
  side?: PreviewCardPrimitive.Positioner.Props["side"];
  sideOffset?: PreviewCardPrimitive.Positioner.Props["sideOffset"];
  /** `card`: a whole surface, with a glass card's corner; otherwise a popover's. */
  variant?: "default" | "card";
}) {
  return (
    <PreviewCardPrimitive.Portal container={usePortalContainer()}>
      <PreviewCardPrimitive.Positioner
        align={align}
        className="z-[140] max-w-(--available-width) data-anchor-hidden:pointer-events-none data-anchor-hidden:opacity-0"
        data-slot="preview-card-positioner"
        side={side}
        sideOffset={sideOffset}
      >
        <PreviewCardPrimitive.Popup
          className={cn(
            "relative origin-(--transform-origin) text-popover-foreground outline-none transition-[scale,opacity] data-ending-style:scale-98 data-starting-style:scale-98 data-ending-style:opacity-0 data-starting-style:opacity-0",
            // A popover's corner (--eq), or the one every liquid glass card shares.
            variant === "card" ? "rounded-[calc(25*var(--eq))]" : "rounded-[calc(17*var(--eq))]",
            className,
          )}
          data-slot="preview-card-popup"
          // `live`: the card follows its trigger, which may swell under the pointer, so the glass
          // reads the page behind it on every frame while it is open.
          render={<GlassCard live />}
          {...props}
        />
      </PreviewCardPrimitive.Positioner>
    </PreviewCardPrimitive.Portal>
  );
}

export { PreviewCard, PreviewCardPopup, PreviewCardTrigger };
