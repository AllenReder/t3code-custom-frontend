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
  glass = false,
  ...props
}: PreviewCardPrimitive.Popup.Props & {
  align?: PreviewCardPrimitive.Positioner.Props["align"];
  side?: PreviewCardPrimitive.Positioner.Props["side"];
  sideOffset?: PreviewCardPrimitive.Positioner.Props["sideOffset"];
  /** A liquid glass card: the glass takes the place of the frosted panel, its corners and shadow. */
  glass?: boolean;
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
            // The corner every liquid glass card shares (see the composer's).
            glass && "rounded-[calc(25*var(--eq))]",
            !glass &&
              "dropdown-glass rounded-lg shadow-[0_16px_40px_-18px_rgb(0_0_0/55%)] before:pointer-events-none before:absolute before:inset-0 before:rounded-[calc(var(--radius-lg)-1px)] before:shadow-[0_1px_--theme(--color-black/4%)] dark:shadow-[0_18px_44px_-18px_rgb(0_0_0/80%)] dark:before:shadow-[0_-1px_--theme(--color-white/6%)]",
            className,
          )}
          data-slot="preview-card-popup"
          // `live`: the card follows its trigger, which may swell under the pointer, so the glass
          // reads the page behind it on every frame while it is open.
          render={glass ? <GlassCard live /> : undefined}
          {...props}
        />
      </PreviewCardPrimitive.Positioner>
    </PreviewCardPrimitive.Portal>
  );
}

export { PreviewCard, PreviewCardPopup, PreviewCardTrigger };
