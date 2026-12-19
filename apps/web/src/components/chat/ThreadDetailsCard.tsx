import { useGT } from "gt-react";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import {
  useLayoutEffect,
  useState,
  type MouseEventHandler,
  type ReactNode,
  type RefObject,
} from "react";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { GlassCard } from "../liquid-glass/glass-card";
import { followGlass } from "../liquid-glass/glass-layer";
import { ScrollArea } from "../ui/scroll-area";
import { cn } from "../../lib/utils";
import { Popover, PopoverPopup, PopoverCreateHandle } from "../ui/popover";
import { selectThreadPanelOpen, useRightPanelStore } from "../../rightPanelStore";
import { useChatCanvas } from "./ChatCanvasContext";
import {
  THREAD_DETAILS_CARD_GAP,
  resolveThreadDetailsCardDensity,
} from "./threadDetailsCardLayout";
import { observeResize } from "../../lib/observeResize";
import { requestWorkspaceFocus } from "../../lib/workspaceFocus";
import { useOwnerWindow } from "../../lib/ownerWindow";
import { PANEL_SLIDE_CLOSE_MS } from "../../panelSlideMotion";

export function ThreadDetailsCard({
  threadRef,
  anchor,
  handle,
  contentKey,
  deferInline = false,
  onContextMenu,
  children,
}: {
  threadRef: ScopedThreadRef;
  anchor: RefObject<Element | null>;
  handle: ReturnType<typeof PopoverCreateHandle>;
  /** Changes when the set of rendered items changes, so cached heights are measured again. */
  contentKey: string;
  /** Defers mounting the inline card while a closing translucent right panel still covers its gutter. */
  deferInline?: boolean | undefined;
  onContextMenu?: MouseEventHandler<HTMLDivElement>;
  children: (density: "full" | "compact" | "essential") => ReactNode;
}) {
  const gt = useGT();
  const ownerWindow = useOwnerWindow();
  const ownerDocument = ownerWindow.document;
  const { environmentId, threadId } = threadRef;
  const threadKey = `${environmentId}:${threadId}`;
  const detailsArea = workspaceAreaProps("details", 3, gt`Thread details`);
  const canvas = useChatCanvas();
  const preferredPlacement = canvas?.preferredDetailsCard ?? null;
  const placement = canvas?.detailsCardPlacement ?? null;
  const mode = placement ? "inline" : "popover";
  const topInset = canvas?.detailsCardTopInset ?? 0;
  const inlineOpen = useRightPanelStore((state) =>
    selectThreadPanelOpen(state.threadPanelVisibilityByThreadKey, threadRef, "inline"),
  );
  const popoverOpen = useRightPanelStore((state) =>
    selectThreadPanelOpen(state.threadPanelVisibilityByThreadKey, threadRef, "popover"),
  );
  const measurementKey = `${threadKey}:${preferredPlacement?.width ?? "popup"}:${contentKey}`;
  const [measurements, setMeasurements] = useState({
    key: measurementKey,
    heights: { full: 0, compact: 0 },
  });
  const contentHeights =
    measurements.key === measurementKey ? measurements.heights : { full: 0, compact: 0 };
  const height = placement?.height ?? Math.max(0, (canvas?.container.height ?? 0) - 52);
  const density = resolveThreadDetailsCardDensity(height, contentHeights);
  const measureDetailsCard = canvas?.measureDetailsCard;
  const cardWidth = preferredPlacement?.width;
  const [contentElement, setContentElement] = useState<HTMLDivElement | null>(null);
  // The inline card is plain conditional rendering, so it stays mounted until its exit
  // transition ends; the popover popup is kept mounted by base-ui for the same reason.
  const [inlineState, setInlineState] = useState<{
    threadKey: string;
    wasOpen: boolean;
    mountedThreadKey: string | null;
    entry: "animate" | "instant";
  }>({
    threadKey,
    wasOpen: inlineOpen,
    mountedThreadKey: inlineOpen ? threadKey : null,
    entry: "animate",
  });
  const [inlineElement, setInlineElement] = useState<HTMLElement | null>(null);
  const transferToInline = mode === "inline" && popoverOpen;
  // "instant" only holds while the card renders this frame; once `deferInline` or a lost
  // placement takes it out of the tree, its next mount is a real appearance.
  const inlineCanRender = placement !== null && !deferInline;
  if (inlineState.threadKey !== threadKey) {
    setInlineState({
      threadKey,
      wasOpen: inlineOpen,
      mountedThreadKey: inlineOpen ? threadKey : null,
      entry: (inlineOpen || transferToInline) && inlineCanRender ? "instant" : "animate",
    });
  } else if (inlineState.wasOpen !== inlineOpen) {
    setInlineState({
      ...inlineState,
      wasOpen: inlineOpen,
      mountedThreadKey: inlineOpen ? threadKey : inlineState.mountedThreadKey,
      entry: inlineOpen ? inlineState.entry : "animate",
    });
  } else if (transferToInline && inlineCanRender && inlineState.entry !== "instant") {
    setInlineState({ ...inlineState, entry: "instant" });
  } else if (!inlineCanRender && inlineState.entry === "instant") {
    setInlineState({ ...inlineState, entry: "animate" });
  }
  // The mode derives from canvas measurements, the preview frame and the
  // inline flag, which live in three stores, so no single write site sees the
  // card leave popover mode. A flag left set would reopen the popover unasked
  // when the card returns to popover mode, so an open popover moves to inline; a card
  // opened as a popover before it measured can turn out to fit beside a preview.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- moves the open flag in the right panel store from popover to inline when the derived mode turns inline
  useLayoutEffect(() => {
    if (mode !== "inline" || !popoverOpen) return;
    const panels = useRightPanelStore.getState();
    panels.setThreadPanelOpen(threadRef, "popover", false);
    panels.setThreadPanelOpen(threadRef, "inline", true);
  }, [mode, popoverOpen, threadRef]);
  // Keeps the mounted inline card's exit transition and its fallback timer in step with the
  // closed state, so the card leaves the tree once the slide has finished.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the DOM listener and fallback timer that unmount the card after its exit slide
  useLayoutEffect(() => {
    if (inlineOpen || !inlineElement || inlineState.mountedThreadKey !== threadKey) return;
    const unmount = () =>
      setInlineState((current) =>
        current.threadKey === threadKey && current.mountedThreadKey === threadKey
          ? { ...current, mountedThreadKey: null }
          : current,
      );
    // Reduced motion removes the transition, so no transitionend arrives.
    if (ownerWindow.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      unmount();
      return;
    }
    const onTransitionEnd = (event: TransitionEvent) => {
      // The top transition can end first; only the slide decides when the card is gone.
      if (event.target === inlineElement && event.propertyName === "translate") unmount();
    };
    inlineElement.addEventListener("transitionend", onTransitionEnd);
    const timer = ownerWindow.setTimeout(unmount, PANEL_SLIDE_CLOSE_MS + 60);
    return () => {
      inlineElement.removeEventListener("transitionend", onTransitionEnd);
      ownerWindow.clearTimeout(timer);
    };
  }, [inlineOpen, inlineElement, inlineState.mountedThreadKey, ownerWindow, threadKey]);
  // The docked card's glass is static, and the card moves without resizing: it slides in and
  // out, the find bar pushes it down (and back up without a transition), and a narrowing canvas
  // pushes it sideways. Each move is followed, or the glass keeps the page it read before.
  const dockedAt = placement ? `${placement.x}:${placement.y}:${inlineOpen}` : null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tells the glass engine the docked card is moving
  useLayoutEffect(() => {
    if (inlineElement && dockedAt !== null) followGlass(inlineElement);
  }, [inlineElement, dockedAt]);
  // Re-measures when the density or measurement key changes, so each density's
  // height is measured once it renders.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- measures the card's DOM height via ResizeObserver and reports it to the canvas
  useLayoutEffect(() => {
    const element = contentElement;
    if (!element || density === "essential") return;
    const measure = () => {
      const frame = element.closest<HTMLElement>("[data-thread-details-card]");
      // Density and preview clearance use the destination height, even while a
      // section's frame is still catching up with its content.
      let next = element.offsetHeight + (frame ? frame.offsetHeight - frame.clientHeight : 0);
      for (const content of element.querySelectorAll<HTMLElement>(
        "[data-thread-details-unit] > div",
      )) {
        next += content.offsetHeight - content.parentElement!.clientHeight;
      }
      // PR and issue lists, servers, repositories, tasks, lineage, side chats and automations scroll as they grow.
      // Counting them toward density would hide the section and workspace controls when the user asks to see more.
      const lists = element.querySelectorAll<HTMLElement>(
        "[data-thread-relationships-panel], [data-thread-side-chats-panel], [data-thread-details-pr-list], [data-thread-details-issue-list], [data-thread-automations-panel], [data-thread-details-server-overflow], [data-thread-details-repository-overflow], [data-thread-details-task-list]",
      );
      const fittingHeight =
        next - Array.from(lists).reduce((sum, list) => sum + list.offsetHeight, 0);
      setMeasurements((current) => {
        const heights = current.key === measurementKey ? current.heights : { full: 0, compact: 0 };
        return current.key === measurementKey && heights[density] === fittingHeight
          ? current
          : { key: measurementKey, heights: { ...heights, [density]: fittingHeight } };
      });
      // Only the laid-out DOM knows the full card height, and the canvas keeps preview
      // frames clear of it, so it is reported from this measure effect.
      if (density === "full" && cardWidth !== undefined) {
        measureDetailsCard?.({
          threadRef: { environmentId, threadId },
          width: cardWidth,
          fullContentHeight: next,
        });
      }
    };
    measure();
    return observeResize(element, measure);
  }, [
    contentElement,
    density,
    measurementKey,
    cardWidth,
    measureDetailsCard,
    environmentId,
    threadId,
  ]);
  const card = (
    <GlassCard
      // Docked, it sits in the gutter the chat keeps clear of it: nothing scrolls behind it.
      still={mode === "inline"}
      className={cn(
        // About concentric with the capsule rows: their 16px radius plus the 9px they sit in from the
        // edge. `composer` is the 24px token.
        "grid max-h-full grid-rows-[minmax(0,1fr)] rounded-composer text-foreground",
        mode === "popover" &&
          "max-h-[min(calc(100dvh-6.5rem),calc(var(--available-height,100dvh)-1rem))]",
      )}
      style={placement ? { maxHeight: height } : undefined}
      onContextMenu={onContextMenu}
      data-thread-details-card
    >
      {/* The content is clipped here, not on the card: the glass and its shadow reach past it. */}
      <div className="grid min-h-0 grid-rows-[minmax(0,1fr)] overflow-hidden rounded-[inherit] contain-paint">
        <ScrollArea scrollFade className="min-h-0">
          <div ref={setContentElement}>{children(density)}</div>
        </ScrollArea>
      </div>
    </GlassCard>
  );
  return (
    <Popover
      handle={handle}
      open={mode === "popover" && popoverOpen}
      onOpenChange={(open, details) => {
        // Escape during a block drag cancels the drag, which listens on the document.
        if (
          !open &&
          details.reason === "escape-key" &&
          details.event.target instanceof Element &&
          details.event.target.closest("[aria-roledescription='sortable'][aria-pressed='true']")
        ) {
          details.cancel();
          details.allowPropagation();
          return;
        }
        const target =
          details.reason === "focus-out"
            ? (details.event as FocusEvent).relatedTarget
            : details.reason === "outside-press"
              ? details.event.target
              : null;
        if (!open && target instanceof Element && target.closest("[data-thread-find-bar]")) {
          details.cancel();
          return;
        }
        useRightPanelStore.getState().setThreadPanelOpen(threadRef, "popover", open);
      }}
    >
      {placement && inlineState.mountedThreadKey === threadKey && !deferInline ? (
        <aside
          ref={setInlineElement}
          {...detailsArea}
          data-workspace-focus-key={`details:${threadRef.environmentId}:${threadRef.threadId}`}
          // `starting:` covers the mount frame, the closed classes cover the exit while it stays mounted.
          className={cn(
            "absolute z-20 transition-[translate,opacity] duration-(--panel-slide-open-duration) ease-(--panel-slide-open-ease) motion-reduce:transition-none",
            inlineOpen &&
              inlineState.entry === "animate" &&
              "starting:translate-x-12 starting:opacity-0",
            // Skip the return transition to avoid overlapping the rising preview.
            topInset > 0 && "transition-[translate,opacity,top]",
            !inlineOpen &&
              "pointer-events-none translate-x-12 opacity-0 duration-(--panel-slide-close-duration) ease-(--panel-slide-close-ease)",
          )}
          style={{
            right: placement.right,
            top: placement.y,
            width: placement.width,
            maxHeight: height,
          }}
          data-density={density}
          data-thread-details-panel="inline"
        >
          {card}
        </aside>
      ) : null}
      {/* Rendered in both modes: base-ui keeps a popup that unmounts mid-open
          mounted, because its exit animation never finishes. Staying in the tree
          lets it close cleanly when the card switches inline. */}
      <PopoverPopup
        {...(mode === "popover" ? detailsArea : {})}
        role="dialog"
        data-workspace-focus-key={`details:${threadRef.environmentId}:${threadRef.threadId}`}
        initialFocus={() => {
          requestWorkspaceFocus({ area: "details" }, ownerDocument);
          return false;
        }}
        anchor={anchor}
        align="end"
        // Account for the panel popup's 8px padding around the card.
        alignOffset={THREAD_DETAILS_CARD_GAP - 8}
        collisionAvoidance={{ side: "shift", align: "shift", fallbackAxisSide: "none" }}
        side="bottom"
        sideOffset={topInset - 8}
        variant="panel-slide"
        padding="none"
      >
        {mode === "popover" ? (
          <div data-density={density} data-thread-details-panel="popover">
            {card}
          </div>
        ) : null}
      </PopoverPopup>
    </Popover>
  );
}
