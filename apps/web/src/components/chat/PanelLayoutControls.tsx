import { Maximize2Icon, Minimize2Icon } from "lucide-react";
import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { useGT } from "gt-react";
import { memo, type CSSProperties, type ReactNode, useLayoutEffect, useRef } from "react";

import { cn } from "~/lib/utils";
import { useOwnerWindow } from "~/lib/ownerWindow";
import { observeResize } from "~/lib/observeResize";
import { usePanelAnimationSettings } from "~/panelAnimations";
import { requestWorkspaceContentFocus } from "~/lib/workspaceFocus";

import type { ThreadPanelPresentation } from "../../rightPanelLayout";
import { GlassButton } from "../liquid-glass/glass-button";
import { GlassButtonGroup, GlassButtonGroupItem } from "../liquid-glass/glass-button-group";
import { followGlass } from "../liquid-glass/glass-layer";
import { PopoverCreateHandle, PopoverTrigger } from "../ui/popover";
import { useMobileSidebarSheetMounted } from "../ui/sidebar";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { preloadThreadTerminalDrawer } from "../PersistentThreadTerminals";
import { BottomPanelIcon, RightPanelIcon, ThreadDetailsPanelIcon } from "./PanelToggleIcons";

/**
 * Marks an open panel with a tinted glyph, as glass toolbars mark an independent toggle that is
 * on: a fill behind it would read as the one selection of a segmented control.
 */
const PANEL_TOGGLE_OPEN = "data-pressed:text-primary";

/** How far into a close (0–1) the returning toggle lands dead-center on its group slot. */
const RETURN_LANDS_AT = 0.94;

/**
 * Where the thread details toggle is: in the group, out of it in the chat header beside the inline
 * right panel, on its way back from there (its place in the group open but empty), or nowhere.
 */
export type ThreadPanelPlace = "group" | "header" | "returning" | "none";

export interface PanelLayoutControlsProps {
  threadPanelPlace?: ThreadPanelPlace;
  showTerminalControl?: boolean;
  showRightPanelControl?: boolean;
  terminalAvailable: boolean;
  terminalOpen: boolean;
  terminalShortcutLabel: string | null;
  threadPanelOpen: boolean;
  threadPanelPresentation: ThreadPanelPresentation;
  threadPanelPopoverHandle?: ReturnType<typeof PopoverCreateHandle>;
  threadPanelShortcutLabel: string | null;
  rightPanelAvailable: boolean;
  rightPanelOpen: boolean;
  rightPanelShortcutLabel: string | null;
  rightPanelUnavailableLabel?: string;
  onToggleTerminal: () => void;
  onToggleThreadPanel: () => void;
  onToggleRightPanel: () => void;
}

export const PanelLayoutControls = memo(function PanelLayoutControls({
  threadPanelPlace = "group",
  showTerminalControl = true,
  showRightPanelControl = true,
  terminalAvailable,
  terminalOpen,
  terminalShortcutLabel,
  threadPanelOpen,
  threadPanelPresentation,
  threadPanelPopoverHandle,
  threadPanelShortcutLabel,
  rightPanelAvailable,
  rightPanelOpen,
  rightPanelShortcutLabel,
  rightPanelUnavailableLabel,
  onToggleTerminal,
  onToggleThreadPanel,
  onToggleRightPanel,
}: PanelLayoutControlsProps) {
  const gt = useGT();
  const ownerDocument = useOwnerWindow().document;
  const { active: panelAnimationsActive, durationMs: panelAnimationDurationMs } =
    usePanelAnimationSettings();
  const closeFromPanelByPointer = useRef(false);
  // Away in the header, its place in the group must not hold the group's one tab stop.
  const threadPanelAway = threadPanelPlace === "header" || threadPanelPlace === "returning";
  // Alone in its group (the chat header's copy), a square item makes the glass a circle.
  const threadPanelAlone = !showTerminalControl && !showRightPanelControl;
  const threadPanelToggle = (
    <GlassButtonGroupItem
      asChild
      className={threadPanelAlone ? "px-0!" : ""}
      disabled={threadPanelAway}
      focusableWhenDisabled={false}
    >
      <TogglePrimitive
        className={cn(PANEL_TOGGLE_OPEN, threadPanelOpen && "text-primary!")}
        pressed={threadPanelOpen}
        onPressedChange={threadPanelPresentation === "popover" ? undefined : onToggleThreadPanel}
        aria-label={gt`Toggle thread details panel`}
      >
        <ThreadDetailsPanelIcon open={threadPanelOpen} />
      </TogglePrimitive>
    </GlassButtonGroupItem>
  );
  const threadPanelControl = (
    <SharedTooltipTrigger
      render={<span className="flex shrink-0" data-thread-panel-toggle />}
      label={
        threadPanelShortcutLabel
          ? gt`Toggle thread details (${{ shortcut: threadPanelShortcutLabel }})`
          : gt`Toggle thread details`
      }
      side="bottom"
    >
      {threadPanelPresentation === "popover" ? (
        <PopoverTrigger handle={threadPanelPopoverHandle} render={threadPanelToggle} />
      ) : (
        threadPanelToggle
      )}
    </SharedTooltipTrigger>
  );

  return (
    <div
      className="flex h-full shrink-0 items-center [-webkit-app-region:no-drag]"
      data-panel-layout-controls
    >
      <GlassButtonGroup size="sm" material="clear" slack={{ x: 64, y: 0 }}>
        {threadPanelPlace === "none" ? null : (
          <span
            className={cn(
              "grid shrink-0 justify-end [[data-panel-animations=true]_&]:transition-[grid-template-columns] [[data-panel-animations=true]_&]:ease-out",
              threadPanelPlace === "header" ? "grid-cols-[0fr]" : "grid-cols-[1fr]",
              threadPanelPlace !== "group" && "opacity-0",
            )}
            style={
              panelAnimationsActive
                ? ({
                    transitionDuration: `${Math.round(
                      panelAnimationDurationMs *
                        (threadPanelPlace === "header" || threadPanelPlace === "returning"
                          ? 0.55
                          : 1),
                    )}ms`,
                    transitionDelay:
                      threadPanelPlace === "returning"
                        ? `${Math.round(panelAnimationDurationMs * 0.05)}ms`
                        : "0ms",
                  } satisfies CSSProperties)
                : undefined
            }
            inert={threadPanelPlace !== "group"}
            data-thread-panel-slot
          >
            {/* Kept to the slot's right edge, which holds still while it opens (its track, mid-way
                between fractions, is narrower than the slot itself). */}
            <span
              className={cn(
                "flex min-w-0 justify-end",
                threadPanelPlace !== "group" && "overflow-hidden",
              )}
            >
              {threadPanelControl}
            </span>
          </span>
        )}
        {showTerminalControl ? (
          <SharedTooltipTrigger
            render={<span className="flex shrink-0" />}
            label={
              terminalAvailable
                ? terminalShortcutLabel
                  ? gt`Toggle terminal drawer (${{ shortcut: terminalShortcutLabel }})`
                  : gt`Toggle terminal drawer`
                : gt`Terminal drawer is unavailable`
            }
            side="bottom"
          >
            <GlassButtonGroupItem asChild>
              <TogglePrimitive
                className={PANEL_TOGGLE_OPEN}
                pressed={terminalOpen}
                onPointerEnter={terminalAvailable ? preloadThreadTerminalDrawer : undefined}
                onFocus={terminalAvailable ? preloadThreadTerminalDrawer : undefined}
                onPressedChange={onToggleTerminal}
                aria-label={gt`Toggle terminal drawer`}
                disabled={!terminalAvailable}
              >
                <BottomPanelIcon open={terminalOpen} />
              </TogglePrimitive>
            </GlassButtonGroupItem>
          </SharedTooltipTrigger>
        ) : null}
        {showRightPanelControl ? (
          <SharedTooltipTrigger
            render={<span className="flex shrink-0" />}
            label={
              rightPanelAvailable
                ? rightPanelShortcutLabel
                  ? gt`Toggle right panel (${{ shortcut: rightPanelShortcutLabel }})`
                  : gt`Toggle right panel`
                : (rightPanelUnavailableLabel ?? gt`Right panel is unavailable`)
            }
            side="bottom"
          >
            <GlassButtonGroupItem asChild>
              <TogglePrimitive
                className={PANEL_TOGGLE_OPEN}
                pressed={rightPanelOpen}
                onPointerDown={() => {
                  // The press moves focus onto this button, so read where it was first.
                  closeFromPanelByPointer.current =
                    rightPanelOpen &&
                    ownerDocument.activeElement?.closest('[data-workspace-area="panel"]') != null;
                }}
                onPressedChange={(_pressed, { event }) => {
                  // Not `instanceof MouseEvent`: a click in a thread pop-out is that window's event.
                  const isPointerClick =
                    "detail" in event && typeof event.detail === "number" && event.detail > 0;
                  const shouldFocusChat = isPointerClick && closeFromPanelByPointer.current;
                  closeFromPanelByPointer.current = false;
                  onToggleRightPanel();
                  if (shouldFocusChat) requestWorkspaceContentFocus(ownerDocument);
                }}
                aria-label={gt`Toggle right panel`}
                data-right-panel-toggle
                disabled={!rightPanelAvailable}
              >
                <RightPanelIcon open={rightPanelOpen} />
              </TogglePrimitive>
            </GlassButtonGroupItem>
          </SharedTooltipTrigger>
        ) : null}
      </GlassButtonGroup>
    </div>
  );
});

export const RightPanelMaximizeControl = memo(function RightPanelMaximizeControl({
  maximized,
  onToggle,
  shortcutLabel,
}: {
  maximized: boolean;
  onToggle: () => void;
  shortcutLabel: string | null;
}) {
  const gt = useGT();
  const label = maximized ? gt`Restore panel size` : gt`Maximize panel`;
  const tooltipLabel = shortcutLabel
    ? maximized
      ? gt`Restore panel size (${{ shortcut: shortcutLabel }})`
      : gt`Maximize panel (${{ shortcut: shortcutLabel }})`
    : label;
  return (
    <SharedTooltipTrigger
      render={
        <GlassButton
          asChild
          size="sm"
          material="clear"
          className="w-8 px-0! [-webkit-app-region:no-drag]"
        >
          <TogglePrimitive
            className={cn(maximized && "text-primary!")}
            pressed={maximized}
            onPressedChange={onToggle}
            aria-label={label}
          >
            {maximized ? <Minimize2Icon /> : <Maximize2Icon />}
          </TogglePrimitive>
        </GlassButton>
      }
      label={tooltipLabel}
      side="bottom"
    />
  );
});

/** The thread panel toggle on a header whose right side the inline right panel covers. */
export function ThreadPanelHeaderControl({
  returning,
  animationsActive,
  animationDurationMs,
  threadPanelOpen,
  threadPanelPresentation,
  threadPanelPopoverHandle,
  threadPanelShortcutLabel,
  onToggleThreadPanel,
}: Pick<
  PanelLayoutControlsProps,
  | "threadPanelOpen"
  | "threadPanelPresentation"
  | "threadPanelPopoverHandle"
  | "threadPanelShortcutLabel"
  | "onToggleThreadPanel"
> & {
  readonly returning: boolean;
  readonly animationsActive: boolean;
  readonly animationDurationMs: number;
}) {
  const gt = useGT();
  const mobileSidebarSheetMounted = useMobileSidebarSheetMounted();
  const ref = useRef<HTMLDivElement | null>(null);
  // Last settled resting rect while open, used as the return start once the header expands on close.
  const openRectRef = useRef<{ left: number; top: number; width: number } | null>(null);
  // Where a slide that was cut short had got to (its viewport left): the next one sets off from there.
  const cutAt = useRef<number | null>(null);
  // How far its glass had melted when that slide was cut short: it comes back from there.
  const cutGlass = useRef<number | null>(null);
  const slidingRef = useRef(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tracks the open toggle's resting viewport position across header resizes so close starts from the exact pixel it sat at
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host || returning) return;
    const header = host.closest("header");
    const record = () => {
      if (slidingRef.current) return;
      const rect = host.getBoundingClientRect();
      if (rect.width > 0)
        openRectRef.current = { left: rect.left, top: rect.top, width: rect.width };
    };
    record();
    if (!header) return;
    return observeResize(header, record);
  }, [returning]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- slides the toggle on the GPU compositor in lockstep with the inline right panel without per-frame glass re-snapshots
  useLayoutEffect(() => {
    const host = ref.current;
    const toggle = host?.querySelector<HTMLElement>("[data-thread-panel-toggle]");
    const slot = host?.ownerDocument.querySelector("[data-thread-panel-slot]");
    const slotToggle = slot?.querySelector("[data-thread-panel-toggle]");
    if (!host || !toggle || !slot || !slotToggle || !animationsActive || animationDurationMs <= 0) {
      cutAt.current = null;
      cutGlass.current = null;
      return;
    }
    const center = (rect: DOMRect) => rect.left + rect.width / 2;
    const slotCenter =
      slot.getBoundingClientRect().right - slotToggle.getBoundingClientRect().width / 2;
    const glassHost = host.querySelector<HTMLElement>("[data-glass-host]");
    const glass = host.querySelector<HTMLElement>("[data-glass-host] > canvas") ?? host;
    const easing = "ease-out";
    const interruptedLeft = cutAt.current;
    const glassFrom = cutGlass.current;
    cutAt.current = null;
    cutGlass.current = null;
    const keepCut = (animation: Animation) => {
      const elapsed = typeof animation.currentTime === "number" ? animation.currentTime : 0;
      if (animation.playState === "running" && elapsed > 0) {
        cutAt.current = host.getBoundingClientRect().left;
      }
    };

    if (!returning) {
      const hostRect = host.getBoundingClientRect();
      openRectRef.current = { left: hostRect.left, top: hostRect.top, width: hostRect.width };
      const toSlot = slotCenter - center(toggle.getBoundingClientRect());
      const from = interruptedLeft === null ? toSlot : interruptedLeft - hostRect.left;
      slidingRef.current = true;
      host.setAttribute("data-glass-no-melt", "");
      if (glassFrom === null) host.setAttribute("data-glass-emerging", "");
      host.style.willChange = "transform";
      const animation = host.animate(
        [{ transform: `translateX(${from}px)` }, { transform: "translateX(0px)" }],
        { duration: animationDurationMs, easing },
      );
      const emerge =
        glassFrom !== null
          ? glassFrom < 1
            ? glass.animate([{ opacity: glassFrom }, { opacity: 1 }], {
                duration: animationDurationMs * 0.5,
                easing,
              })
            : null
          : glass.animate([{ opacity: 0 }, { opacity: 1 }], {
              delay: animationDurationMs * 0.12,
              duration: animationDurationMs * 0.35,
              easing,
              fill: "backwards",
            });
      let disposed = false;
      const clearEmerging = () => {
        if (!disposed) host.removeAttribute("data-glass-emerging");
      };
      if (emerge) void emerge.finished.then(clearEmerging, clearEmerging);
      void animation.finished.then(
        () => {
          if (disposed) return;
          slidingRef.current = false;
          host.removeAttribute("data-glass-no-melt");
          host.removeAttribute("data-glass-emerging");
          host.style.willChange = "";
          const settled = host.getBoundingClientRect();
          if (settled.width > 0) {
            openRectRef.current = { left: settled.left, top: settled.top, width: settled.width };
          }
          // Single backdrop refresh at the settled header position without re-reading styles or surroundings.
          glassHost?.dispatchEvent(new Event("glass-repaint"));
        },
        () => undefined,
      );
      return () => {
        disposed = true;
        slidingRef.current = false;
        keepCut(animation);
        if (
          emerge?.playState === "running" &&
          typeof emerge.currentTime === "number" &&
          emerge.currentTime > 0
        ) {
          cutGlass.current = Number(getComputedStyle(glass).opacity);
        }
        animation.cancel();
        emerge?.cancel();
        host.removeAttribute("data-glass-no-melt");
        host.removeAttribute("data-glass-emerging");
        host.style.willChange = "";
      };
    }

    // Returning: pin at the last open viewport position (header already expanded to full width),
    // glide in lockstep with the right panel's left edge, and dissolve the circle's glass before
    // the icon enters the expanding group pill.
    const fallbackRect = host.getBoundingClientRect();
    const startLeft = interruptedLeft ?? openRectRef.current?.left ?? fallbackRect.left;
    const startTop = openRectRef.current?.top ?? fallbackRect.top;
    const startWidth = openRectRef.current?.width ?? fallbackRect.width;
    const toSlot = slotCenter - (startLeft + startWidth / 2);
    slidingRef.current = true;
    host.setAttribute("data-glass-no-melt", "");
    Object.assign(host.style, {
      position: "fixed",
      left: `${startLeft}px`,
      top: `${startTop}px`,
      right: "auto",
      willChange: "transform",
    });
    const duration = animationDurationMs * RETURN_LANDS_AT;
    const slide = host.animate(
      [{ transform: "translateX(0px)" }, { transform: `translateX(${toSlot}px)` }],
      { duration, easing, fill: "forwards" },
    );
    const melt = glass.animate([{ opacity: glassFrom ?? 1 }, { opacity: 0 }], {
      delay: duration * 0.42,
      duration: duration * 0.36,
      easing: "ease-out",
      fill: "forwards",
    });
    return () => {
      slidingRef.current = false;
      keepCut(slide);
      if (
        melt.playState === "running" &&
        typeof melt.currentTime === "number" &&
        melt.currentTime > 0
      ) {
        cutGlass.current = Number(getComputedStyle(glass).opacity);
      }
      slide.cancel();
      melt.cancel();
      host.removeAttribute("data-glass-no-melt");
      for (const property of ["position", "left", "top", "right", "will-change"]) {
        host.style.removeProperty(property);
      }
    };
  }, [animationDurationMs, animationsActive, returning]);

  const toggleButton = (
    <GlassButton
      asChild
      size="sm"
      material="clear"
      className="w-8 px-0! in-data-[glass-emerging]:border-transparent! in-data-[glass-emerging]:bg-transparent! in-data-[glass-emerging]:shadow-none! in-data-[glass-emerging]:backdrop-blur-none!"
    >
      <TogglePrimitive
        className={cn(PANEL_TOGGLE_OPEN, threadPanelOpen && "text-primary!")}
        pressed={threadPanelOpen}
        onPressedChange={threadPanelPresentation === "popover" ? undefined : onToggleThreadPanel}
        aria-label={gt`Toggle thread details panel`}
      >
        <ThreadDetailsPanelIcon open={threadPanelOpen} />
      </TogglePrimitive>
    </GlassButton>
  );

  return (
    <div
      ref={ref}
      className={cn(
        "absolute top-[var(--workspace-controls-top)] right-[calc(env(safe-area-inset-right)+0.5rem)] z-50 mr-px flex h-[var(--workspace-topbar-height)] items-center [-webkit-app-region:no-drag]",
        mobileSidebarSheetMounted && "hidden",
      )}
      inert={returning}
      data-glass-skip
      data-workspace-titlebar-controls
    >
      <div
        className="flex h-full shrink-0 items-center [-webkit-app-region:no-drag]"
        data-panel-layout-controls
      >
        <SharedTooltipTrigger
          render={<span className="flex shrink-0" data-thread-panel-toggle />}
          label={
            threadPanelShortcutLabel
              ? gt`Toggle thread details (${{ shortcut: threadPanelShortcutLabel }})`
              : gt`Toggle thread details`
          }
          side="bottom"
        >
          {threadPanelPresentation === "popover" ? (
            <PopoverTrigger handle={threadPanelPopoverHandle} render={toggleButton} />
          ) : (
            toggleButton
          )}
        </SharedTooltipTrigger>
      </div>
    </div>
  );
}

/** The window's top-right panel controls, with the maximize toggle while the panel is open. */
export function WorkspaceTitlebarControls(props: {
  readonly showMaximizeControl: boolean;
  readonly rightPanelOpen: boolean;
  readonly animationsActive: boolean;
  readonly maximized: boolean;
  readonly onToggleMaximized: () => void;
  readonly maximizeShortcutLabel: string | null;
  readonly children: ReactNode;
}) {
  const mobileSidebarSheetMounted = useMobileSidebarSheetMounted();
  const { durationMs: panelAnimationDurationMs } = usePanelAnimationSettings();
  const maximizeRef = useRef<HTMLSpanElement | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- opening moves the mounted maximize glass beside the shrinking group without resizing it, which the glass engine only sees through followGlass
  useLayoutEffect(() => {
    if (props.rightPanelOpen && maximizeRef.current) followGlass(maximizeRef.current);
  }, [props.rightPanelOpen]);
  return (
    <div
      className={cn(
        "pointer-events-none fixed top-[var(--workspace-controls-top)] right-[var(--workspace-controls-right)] z-50 mr-px flex h-[var(--workspace-topbar-height)] items-center gap-2 [-webkit-app-region:no-drag]",
        mobileSidebarSheetMounted && "hidden",
      )}
      // The header's thread details toggle leaves from beside this group: a rim that pictured the
      // group, lit by the press that opened the panel, would carry that light away with it.
      data-glass-skip
      data-workspace-titlebar-controls
    >
      {props.showMaximizeControl ? (
        <span
          ref={maximizeRef}
          aria-hidden={!props.rightPanelOpen}
          // Fading out on close would show it beside the thread details toggle that replaces it.
          className={cn(
            "flex shrink-0",
            props.rightPanelOpen &&
              props.animationsActive &&
              "motion-safe:transition-opacity motion-safe:ease-out",
            props.rightPanelOpen
              ? "pointer-events-auto opacity-100"
              : "pointer-events-none absolute right-full mr-2 opacity-0",
          )}
          data-glass-no-melt={props.rightPanelOpen ? undefined : ""}
          style={
            props.rightPanelOpen && props.animationsActive
              ? ({
                  transitionDelay: `${Math.round(panelAnimationDurationMs * 0.35)}ms`,
                  transitionDuration: `${Math.round(panelAnimationDurationMs * 0.65)}ms`,
                } satisfies CSSProperties)
              : undefined
          }
          inert={!props.rightPanelOpen}
        >
          <RightPanelMaximizeControl
            maximized={props.maximized}
            onToggle={props.onToggleMaximized}
            shortcutLabel={props.maximizeShortcutLabel}
          />
        </span>
      ) : null}
      <div className="pointer-events-auto flex h-full items-center">{props.children}</div>
    </div>
  );
}
