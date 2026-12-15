import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { use } from "react";

import { GlassCard } from "~/components/liquid-glass/glass-card";
import { GlassPopupContext, GlassPopupSurface } from "~/components/liquid-glass/glass-popup";
import { cn } from "~/lib/utils";
import { panelSlideMotionStyle } from "~/panelSlideMotion";

import { renderClosingPositioner } from "./closing-positioner";
import { OpenPopupRegistration, PopupActionsProvider, usePopupActionsRef } from "./open-popups";
import { usePortalContainer } from "./portal-container";

const PopoverCreateHandle = PopoverPrimitive.createHandle;

function Popover<Payload = unknown>(props: PopoverPrimitive.Root.Props<Payload>) {
  const actionsRef = usePopupActionsRef(props.actionsRef);
  return (
    <PopupActionsProvider value={actionsRef}>
      <PopoverPrimitive.Root {...props} actionsRef={actionsRef} />
    </PopupActionsProvider>
  );
}

function PopoverTrigger({ className, children, ...props }: PopoverPrimitive.Trigger.Props) {
  return (
    <PopoverPrimitive.Trigger className={className} data-slot="popover-trigger" {...props}>
      {children}
    </PopoverPrimitive.Trigger>
  );
}

const popoverPopupWidthClassName = {
  auto: "",
  sm: "w-64",
  md: "w-80",
  lg: "w-96",
} as const;

const popoverViewportPaddingClassName = {
  default: "py-4 [--viewport-inline-padding:--spacing(4)]",
  compact: "py-2 [--viewport-inline-padding:--spacing(3)]",
  none: "py-0 [--viewport-inline-padding:0px]",
} as const;

function PopoverPopup({
  children,
  className,
  style,
  padding = "default",
  variant = "default",
  width = "auto",
  side = "bottom",
  align = "center",
  sideOffset = 4,
  alignOffset = 0,
  collisionAvoidance,
  tooltipStyle = false,
  keepMounted = false,
  anchor,
  touchBackdrop = false,
  ...props
}: PopoverPrimitive.Popup.Props & {
  padding?: keyof typeof popoverViewportPaddingClassName;
  variant?: "default" | "card" | "panel" | "panel-slide";
  side?: PopoverPrimitive.Positioner.Props["side"];
  align?: PopoverPrimitive.Positioner.Props["align"];
  sideOffset?: PopoverPrimitive.Positioner.Props["sideOffset"];
  alignOffset?: PopoverPrimitive.Positioner.Props["alignOffset"];
  collisionAvoidance?: PopoverPrimitive.Positioner.Props["collisionAvoidance"];
  tooltipStyle?: boolean;
  keepMounted?: PopoverPrimitive.Portal.Props["keepMounted"];
  anchor?: PopoverPrimitive.Positioner.Props["anchor"];
  width?: keyof typeof popoverPopupWidthClassName;
  touchBackdrop?: boolean;
}) {
  // Viewport rekeys on close; persistent single-trigger forms need stable containers for drafts and submit
  // guards.
  const Viewport = keepMounted ? "div" : PopoverPrimitive.Viewport;
  // `panel-slide` is the panel treatment plus a top-right reveal; the reveal lives on the
  // popup itself because base-ui only waits for the popup's own animations before unmounting it.
  const isPanel = variant === "panel" || variant === "panel-slide";
  // Inside a liquid glass popup the trigger's glass becomes this popup's surface, in place of
  // its fill, border, shadow and scale-in.
  const glass = use(GlassPopupContext);
  // Any other popup but a panel is a liquid glass card.
  const surface = !glass && !isPanel;
  return (
    <PopoverPrimitive.Portal container={usePortalContainer()} keepMounted={keepMounted}>
      {/* A kept-mounted portal stays mounted while closed, so it cannot tell when it is open. */}
      {keepMounted ? null : <OpenPopupRegistration />}
      {touchBackdrop ? (
        // On touch, the backdrop consumes outside taps so closing cannot also activate the control beneath.
        <PopoverPrimitive.Backdrop
          className="fixed inset-0 z-[130] hidden pointer-coarse:block"
          data-slot="popover-backdrop"
        />
      ) : null}
      <PopoverPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        collisionAvoidance={collisionAvoidance}
        collisionPadding={isPanel ? 0 : undefined}
        className={cn(
          "h-(--positioner-height) max-h-(--available-height) w-(--positioner-width) max-w-(--available-width) data-anchor-hidden:pointer-events-none data-anchor-hidden:opacity-0",
          // Kept-mounted positioners first paint at the window origin, so a transform transition slides them in from there.
          !keepMounted && "transition-transform data-instant:transition-none",
          // A panel opened as a popover joins the popover tier (50), so a resized preview
          // mini-player (47–49) never paints over it.
          isPanel
            ? "z-50 w-[min(calc(var(--thread-details-panel-width)+--spacing(4)),calc(var(--anchor-width)---spacing(2)))] transition-[top] duration-150 ease-out data-instant:transition-[top] motion-reduce:transition-none motion-reduce:data-instant:transition-none"
            : "z-[130]",
        )}
        data-slot="popover-positioner"
        render={renderClosingPositioner}
        side={side}
        sideOffset={sideOffset}
      >
        <PopoverPrimitive.Popup
          className={cn(
            glass
              ? // Looks like a 25px circle (--eq), like every glass card; the content sits 4px in.
                "relative flex h-(--popup-height,auto) w-(--popup-width,auto) rounded-glass-card p-1 text-popover-foreground outline-none [-webkit-app-region:no-drag]"
              : "relative flex h-(--popup-height,auto) w-(--popup-width,auto) origin-(--transform-origin) text-popover-foreground outline-none transition-[width,height,scale,opacity] data-ending-style:opacity-0 data-starting-style:opacity-0",
            !glass && [
              // A slide replaces the scale-in, so the two never stack on the same popup.
              variant !== "panel-slide" &&
                "data-ending-style:scale-98 data-starting-style:scale-98",
              // Without it, Chromium re-snaps text after the scale-in at fractional zoom, so hovered rows jump a pixel.
              "will-change-[scale]",
              // Electron drag hit-testing ignores z-index; popups over a drag region would swallow hover.
              "[-webkit-app-region:no-drag]",
              // A menu's corner, under half the height of two lines of text, so only a one-line
              // popover is drawn as a capsule; a tooltip-style one has a tooltip's corner, and a
              // popover that holds a whole surface the command palette's (--eq).
              surface &&
                (tooltipStyle
                  ? "w-fit rounded-2xl text-xs"
                  : variant === "card"
                    ? "rounded-glass-card"
                    : "rounded-glass-popup"),
              width !== "auto" && ["max-w-[calc(100vw-2rem)]", popoverPopupWidthClassName[width]],
              isPanel && "w-full overflow-visible rounded-none",
              variant === "panel-slide" &&
                // `translate-*` and `scale-*` set individual transform properties, so `transform` would not transition them.
                "origin-top-right transition-[translate,scale,width,height,opacity] duration-(--panel-reveal-open-duration) ease-(--panel-reveal-open-ease) data-ending-style:duration-(--panel-reveal-close-duration) data-ending-style:ease-(--panel-reveal-close-ease) data-ending-style:translate-x-2 data-ending-style:-translate-y-1.5 data-ending-style:scale-95 data-starting-style:translate-x-2 data-starting-style:-translate-y-1.5 data-starting-style:scale-95 motion-reduce:transition-none",
            ],
            className,
          )}
          style={
            variant === "panel-slide"
              ? (state) => ({
                  ...panelSlideMotionStyle,
                  ...(typeof style === "function" ? style(state) : style),
                })
              : style
          }
          // The reveal scales the popup's glass from its corner.
          data-glass-scaled={variant === "panel-slide" || undefined}
          data-slot="popover-popup"
          {...(glass && { "data-glass-popup": "", "data-glass-skip": "" })}
          // A liquid glass card in place of the fill, border and shadow; `live`, as every popup.
          render={surface ? <GlassCard live /> : undefined}
          {...props}
        >
          {glass ? <GlassPopupSurface popup={glass} /> : null}
          <Viewport
            className={cn(
              "relative size-full max-h-(--available-height) overflow-clip px-(--viewport-inline-padding) has-data-[slot=calendar]:p-2 data-instant:transition-none **:data-current:data-ending-style:opacity-0 **:data-current:data-starting-style:opacity-0 **:data-previous:data-ending-style:opacity-0 **:data-previous:data-starting-style:opacity-0 **:data-current:w-[calc(var(--popup-width)-2*var(--viewport-inline-padding)-2px)] **:data-previous:w-[calc(var(--popup-width)-2*var(--viewport-inline-padding)-2px)] **:data-current:opacity-100 **:data-previous:opacity-100 **:data-current:transition-opacity **:data-previous:transition-opacity",
              tooltipStyle && padding === "default"
                ? "py-1 [--viewport-inline-padding:--spacing(2)]"
                : popoverViewportPaddingClassName[padding],
              // A panel scrolls inside its own card; a scrolling viewport would clip the card's shadow.
              !tooltipStyle && !isPanel && "not-data-transitioning:overflow-y-auto",
              isPanel && "overflow-visible py-2 [--viewport-inline-padding:--spacing(2)]",
              surface && "rounded-[inherit]",
              // Concentric: 25 − the 4px padding.
              glass && "max-h-[calc(var(--available-height)-1rem)] rounded-[calc(21*var(--eq))]",
            )}
            data-slot="popover-viewport"
            {...(glass && { "data-glass-list": "" })}
          >
            {children}
          </Viewport>
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

function PopoverClose({ ...props }: PopoverPrimitive.Close.Props) {
  return <PopoverPrimitive.Close data-slot="popover-close" {...props} />;
}

function PopoverTitle({ className, ...props }: PopoverPrimitive.Title.Props) {
  return (
    <PopoverPrimitive.Title
      className={cn("font-semibold text-sm leading-none", className)}
      data-slot="popover-title"
      {...props}
    />
  );
}

export {
  PopoverCreateHandle,
  Popover,
  PopoverTrigger,
  PopoverPopup,
  PopoverPopup as PopoverContent,
  PopoverTitle,
  PopoverClose,
};
