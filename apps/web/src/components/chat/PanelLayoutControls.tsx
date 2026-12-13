import { Maximize2Icon, Minimize2Icon } from "lucide-react";
import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { useGT } from "gt-react";
import { memo, type ReactNode, useLayoutEffect, useRef } from "react";

import { cn } from "~/lib/utils";
import { useOwnerWindow } from "~/lib/ownerWindow";
import { followGlass } from "~/components/liquid-glass/glass-layer";
import { requestWorkspaceContentFocus } from "~/lib/workspaceFocus";

import type { ThreadPanelPresentation } from "../../rightPanelLayout";
import { GlassButtonGroup, GlassButtonGroupItem } from "../liquid-glass/glass-button-group";
import { PopoverCreateHandle, PopoverTrigger } from "../ui/popover";
import { useMobileSidebarSheetMounted } from "../ui/sidebar";
import { Toggle } from "../ui/toggle";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { preloadThreadTerminalDrawer } from "../PersistentThreadTerminals";
import { BottomPanelIcon, RightPanelIcon, ThreadDetailsPanelIcon } from "./PanelToggleIcons";

/**
 * Marks an open panel with a tinted glyph, as glass toolbars mark an independent toggle that is
 * on: a fill behind it would read as the one selection of a segmented control.
 */
const PANEL_TOGGLE_OPEN = "data-pressed:text-primary";

/** How far into a close (0–1) the returning toggle has landed in the group and melted into it. */
const RETURN_LANDS_AT = 0.8;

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
        className={PANEL_TOGGLE_OPEN}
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
      <GlassButtonGroup size="sm" material="clear">
        {threadPanelPlace === "none" ? null : (
          <span
            className={cn(
              "grid shrink-0 justify-end [[data-panel-animations=true]_&]:transition-[grid-template-columns] [[data-panel-animations=true]_&]:duration-(--panel-animation-duration) [[data-panel-animations=true]_&]:ease-out",
              threadPanelPlace === "header" ? "grid-cols-[0fr]" : "grid-cols-[1fr]",
              threadPanelPlace !== "group" && "opacity-0",
            )}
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
        <Toggle
          className="shrink-0 [-webkit-app-region:no-drag]"
          pressed={maximized}
          onPressedChange={onToggle}
          aria-label={label}
          variant="ghost"
          size="sm"
        >
          {maximized ? <Minimize2Icon className="size-4" /> : <Maximize2Icon className="size-4" />}
        </Toggle>
      }
      label={tooltipLabel}
      side="bottom"
    />
  );
});

/** The thread panel toggle on a header whose right side the inline right panel covers. */
export function ThreadPanelHeaderControl({
  returning,
  ...props
}: PanelLayoutControlsProps & { readonly returning: boolean }) {
  const mobileSidebarSheetMounted = useMobileSidebarSheetMounted();
  const ref = useRef<HTMLDivElement | null>(null);
  // Where a slide that was cut short had got to (its viewport left): the next one sets off from there.
  const cutAt = useRef<number | null>(null);
  // How far its glass had melted when that slide was cut short: it comes back from there.
  const cutGlass = useRef<number | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- slides the toggle between its place in the titlebar group and this header before the commit paints, timed by the panel's own transition; cancelled on change or unmount.
  useLayoutEffect(() => {
    const host = ref.current;
    const toggle = host?.querySelector("[data-thread-panel-toggle]");
    const slot = host?.ownerDocument.querySelector("[data-thread-panel-slot]");
    const slotToggle = slot?.querySelector("[data-thread-panel-toggle]");
    const panel = host?.ownerDocument.querySelector("[data-preview-panel-mode='inline']");
    const timing = panel?.getAnimations()[0]?.effect?.getTiming();
    if (!host || !toggle || !slot || !slotToggle || !panel || !timing) return;
    // The slot's right edge holds still while it opens or closes, and its wider toggle stays
    // flush with it: the icons line up at their centres.
    const center = (rect: DOMRect) => rect.left + rect.width / 2;
    const toSlot =
      slot.getBoundingClientRect().right -
      slotToggle.getBoundingClientRect().width / 2 -
      center(toggle.getBoundingClientRect());
    const easing = getComputedStyle(panel).transitionTimingFunction;
    const from = cutAt.current === null ? null : cutAt.current - host.getBoundingClientRect().left;
    const glassFrom = cutGlass.current;
    cutAt.current = null;
    cutGlass.current = null;
    const glass = host.querySelector("[data-glass-host] > canvas") ?? host;
    const keepCut = (animation: Animation) => {
      if (animation.playState === "running") cutAt.current = host.getBoundingClientRect().left;
    };
    if (!returning) {
      // Leaving, it rides the header, whose edge the panel carries out.
      const animation = host.animate(
        [{ transform: `translateX(${from ?? toSlot}px)` }, { transform: "none" }],
        { ...timing, easing },
      );
      const unmelt =
        glassFrom === null || glassFrom >= 1
          ? null
          : glass.animate([{ opacity: glassFrom }, { opacity: 1 }], { ...timing, easing });
      followGlass(host);
      return () => {
        keepCut(animation);
        animation.cancel();
        unmelt?.cancel();
      };
    }
    // Returning, it lets go of the header and lands early: the panel unmounts as its transition
    // ends, and that commit takes the frames that would show the last of it.
    const { left, top } = host.getBoundingClientRect();
    Object.assign(host.style, {
      position: "fixed",
      left: `${left}px`,
      top: `${top}px`,
      right: "auto",
    });
    const duration = Number(timing.duration) * RETURN_LANDS_AT;
    const slide = host.animate(
      [{ transform: `translateX(${from ?? 0}px)` }, { transform: `translateX(${toSlot}px)` }],
      {
        ...timing,
        duration,
        easing,
        fill: "forwards",
      },
    );
    // Only its glass melts into the group's: the icon lands on the group's own, which takes over unseen.
    const melt = glass.animate([{ opacity: 1 }, { opacity: 0 }], {
      delay: (timing.delay ?? 0) + duration / 2,
      duration: duration / 2,
      fill: "forwards",
    });
    followGlass(host);
    return () => {
      keepCut(slide);
      if (melt.playState === "running") cutGlass.current = Number(getComputedStyle(glass).opacity);
      slide.cancel();
      melt.cancel();
      for (const property of ["position", "left", "top", "right"])
        host.style.removeProperty(property);
    };
  }, [returning]);
  return (
    <div
      ref={ref}
      className={cn(
        "absolute top-[var(--workspace-controls-top)] right-[calc(env(safe-area-inset-right)+0.75rem)] z-50 flex h-[var(--workspace-topbar-height)] items-center [-webkit-app-region:no-drag]",
        mobileSidebarSheetMounted && "hidden",
      )}
      inert={returning}
      data-workspace-titlebar-controls
    >
      <PanelLayoutControls {...props} showTerminalControl={false} showRightPanelControl={false} />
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
  return (
    <div
      className={cn(
        "pointer-events-none fixed top-[var(--workspace-controls-top)] right-[var(--workspace-controls-right)] z-50 mr-px flex h-[var(--workspace-topbar-height)] items-center gap-1 [-webkit-app-region:no-drag]",
        mobileSidebarSheetMounted && "hidden",
      )}
      // The header's thread details toggle leaves from beside this group: a rim that pictured the
      // group, lit by the press that opened the panel, would carry that light away with it.
      data-glass-skip
      data-workspace-titlebar-controls
    >
      {props.showMaximizeControl ? (
        <span
          aria-hidden={!props.rightPanelOpen}
          // Fading out on close would show it beside the thread details toggle that replaces it.
          className={cn(
            "flex shrink-0",
            props.rightPanelOpen &&
              props.animationsActive &&
              "motion-safe:transition-opacity motion-safe:duration-(--panel-animation-duration) motion-safe:ease-out",
            props.rightPanelOpen
              ? "pointer-events-auto opacity-100"
              : "pointer-events-none absolute right-full mr-1 opacity-0",
          )}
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
