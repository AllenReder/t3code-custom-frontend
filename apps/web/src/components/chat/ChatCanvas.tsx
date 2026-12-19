import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { useStore } from "zustand";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { ChatCanvasContext, ChatCanvasTimelineContext } from "./ChatCanvasContext";
import type { ChatCanvasPreview } from "./chatCanvasLayout";
import {
  resolveCardLaneAnchor,
  resolveChatCanvasModel,
  selectCanvasMeasurements,
  type ChatCanvasMeasurements,
  type ChatCanvasStore,
} from "./canvasStore";
import { selectThreadPanelOpen, useRightPanelStore } from "../../rightPanelStore";
import { usePanelAnimationSettings } from "../../panelAnimations";
import { observeResize } from "../../lib/observeResize";
import { useChatSurface, useWallpaperRevision } from "../../wallpaper";
import { startTurnBackdrops } from "./turnBackdrops";
import type { ScopedThreadRef } from "@t3tools/contracts";
import {
  CHAT_LANE_CLOSE_MS,
  CHAT_LANE_OPEN_MS,
  panelSlideMotionStyle,
} from "../../panelSlideMotion";

function panelWidthTransitions(element: HTMLElement) {
  const panels = element
    .closest("[data-panel-animations]")
    ?.querySelectorAll('[data-slot="sidebar-gap"], [data-preview-panel-mode="inline"]');
  return Array.from(panels ?? []).flatMap((panel) =>
    panel
      .getAnimations()
      .filter(
        (animation): animation is CSSTransition =>
          animation instanceof CSSTransition &&
          animation.transitionProperty === "width" &&
          animation.playState === "running",
      ),
  );
}

// Sample only the layout panels; seeking unrelated transitions can change their lifecycle.
function measureTransitionWidths(element: HTMLElement, transitions: CSSTransition[]) {
  if (transitions.length === 0) return null;
  const times = transitions.map((animation) => animation.currentTime);
  const endTimes = transitions.map((animation) =>
    Number(animation.effect?.getComputedTiming().endTime ?? 0),
  );
  // Opposite panel transitions can reach their narrowest points at different times.
  transitions.forEach((animation, index) => {
    animation.currentTime = 0;
    const startWidth = element.clientWidth;
    animation.currentTime = endTimes[index] ?? 0;
    if (startWidth < element.clientWidth) animation.currentTime = 0;
  });
  const narrowestWidth = element.clientWidth;
  transitions.forEach((animation, index) => {
    animation.currentTime = endTimes[index] ?? 0;
  });
  const endWidth = element.clientWidth;
  transitions.forEach((animation, index) => {
    animation.currentTime = times[index] ?? null;
  });
  return { transitions, narrowestWidth, endWidth };
}

function readLaneCenterX(canvas: HTMLElement): number {
  const shell = canvas.querySelector<HTMLElement>('[data-slot="composer-shell"]');
  const rect = (shell ?? canvas).getBoundingClientRect();
  return rect.left + rect.width / 2;
}

export function ChatCanvas({
  store,
  threadRef,
  preview,
  composerOverlayElement,
  detailsCardTopInset = 0,
  rightPanelOpen,
  children,
  ...props
}: Omit<ComponentProps<"div">, "className" | "style" | "ref"> & {
  store: ChatCanvasStore;
  /** Beside the canvas, so it decides which remembered width the first layout uses. */
  rightPanelOpen: boolean;
  /** The thread whose details card sits on the canvas; other threads' measurements are stale. */
  threadRef: ScopedThreadRef | null;
  /** The thread's mini player while it renders on this canvas. */
  preview: ChatCanvasPreview | null;
  composerOverlayElement: HTMLElement | null;
  detailsCardTopInset?: number;
}) {
  const elementRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const widthProbeRef = useRef<HTMLDivElement | null>(null);
  const htmlPreviewWidthProbeRef = useRef<HTMLDivElement | null>(null);
  const detailsCardWidthProbeRef = useRef<HTMLDivElement | null>(null);
  const [timelineElement, registerTimeline] = useState<HTMLElement | null>(null);
  const [chatColumn, setChatColumn] = useState<HTMLElement | null>(null);
  const [backdropHost, setBackdropHost] = useState<HTMLElement | null>(null);
  const { active: panelAnimationsActive, durationMs: panelAnimationDurationMs } =
    usePanelAnimationSettings();
  const lastStableRef = useRef<{
    threadKey: string | null;
    rightPanelOpen: boolean;
    centerX: number;
  } | null>(null);
  const panelSlidingRef = useRef(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- finds the chat column in the DOM, and where the wallpaper backdrop is portaled
  useLayoutEffect(() => {
    const column = elementRef.current?.closest<HTMLElement>("[data-chat-column]") ?? null;
    setChatColumn(column);
    // A side chat's backdrop covers the whole right panel, its tabs and header too, as the main
    // chat's reaches under the thread header.
    setBackdropHost(
      elementRef.current?.closest<HTMLElement>('[data-preview-panel-mode="inline"]') ?? column,
    );
  }, []);
  const wallpaper = useWallpaperRevision();
  const [chatSurface] = useChatSurface();
  const turnCards = wallpaper !== null && chatSurface === "turn";
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- draws the turn cards, DOM outside React behind the timeline's rows
  useEffect(() => {
    if (turnCards && elementRef.current) return startTurnBackdrops(elementRef.current);
  }, [turnCards]);
  const measurements = useStore(store, (state) => selectCanvasMeasurements(state, rightPanelOpen));
  const detailsCardMeasurement = useStore(store, (state) => state.detailsCardMeasurement);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- observes canvas, find bar and timeline resizes and writes the measurements to the canvas store
  useLayoutEffect(() => {
    const element = elementRef.current;
    const probe = widthProbeRef.current;
    const htmlPreviewProbe = htmlPreviewWidthProbeRef.current;
    const detailsCardProbe = detailsCardWidthProbeRef.current;
    if (!element || !probe || !htmlPreviewProbe || !detailsCardProbe) return;
    const findBar =
      detailsCardTopInset > 0 ? element.querySelector<HTMLElement>("[data-thread-find-bar]") : null;
    let disposed = false;
    // Seeking forces layout, so it runs once when a transition starts, not every frame.
    let transitionWidths:
      | (NonNullable<ReturnType<typeof measureTransitionWidths>> &
          NonNullable<ChatCanvasMeasurements["transition"]>)
      | null = null;
    const measure = () => {
      const width = element.clientWidth;
      const transitions = panelWidthTransitions(element);
      if (
        transitions.length !== (transitionWidths?.transitions.length ?? 0) ||
        transitions.some((animation, index) => animation !== transitionWidths?.transitions[index])
      ) {
        const sampled = measureTransitionWidths(element, transitions);
        // Toggling the right panel restarts this effect, so what a replaced transition was doing
        // comes from the store. The new one starts from the frame it interrupted.
        const previous = store.getState().measurements;
        const settling = sampled && {
          ...sampled,
          narrowestWidth: previous.transition
            ? Math.min(sampled.narrowestWidth, previous.narrowestWidth ?? previous.width)
            : sampled.narrowestWidth,
          // A canvas that mounts mid-transition has no earlier frame; it starts where it will end.
          from: resolveCardLaneAnchor(
            previous.width > 0 ? previous : { ...previous, width: sampled.endWidth },
          ),
        };
        transitionWidths = settling;
        // The last resize can arrive while the transitions still count as running.
        if (settling) {
          void Promise.allSettled(settling.transitions.map((animation) => animation.finished)).then(
            () => {
              if (disposed || transitionWidths !== settling) return;
              measure();
            },
          );
        }
      }
      const canvasBounds = element.getBoundingClientRect();
      const findBarBounds = findBar?.getBoundingClientRect();
      const styles = getComputedStyle(probe);
      store.getState().setMeasurements(
        {
          findBar:
            detailsCardTopInset > 0
              ? {
                  left: findBarBounds ? findBarBounds.left - canvasBounds.left : 0,
                  right: findBarBounds ? findBarBounds.right - canvasBounds.left : 0,
                  bottom: findBarBounds ? findBarBounds.bottom - canvasBounds.top : 0,
                }
              : null,
          width,
          narrowestWidth: transitionWidths?.narrowestWidth ?? width,
          ...(transitionWidths && {
            transition: { from: transitionWidths.from, endWidth: transitionWidths.endWidth },
          }),
          height: element.clientHeight,
          padding: Number.parseFloat(styles.paddingLeft),
          maxChatWidth: Number.parseFloat(styles.width),
          maxHtmlPreviewWidth: Number.parseFloat(getComputedStyle(htmlPreviewProbe).width),
          minChatWidth: Number.parseFloat(styles.minWidth),
          detailsCardWidth: Number.parseFloat(getComputedStyle(detailsCardProbe).width),
          composerHeight: composerOverlayElement?.getBoundingClientRect().height ?? 0,
          timelineGutter: timelineElement
            ? (timelineElement.offsetWidth - timelineElement.clientWidth) / 2
            : 0,
        },
        rightPanelOpen,
      );
      if (
        !panelSlidingRef.current &&
        lastStableRef.current &&
        lastStableRef.current.rightPanelOpen === rightPanelOpen
      ) {
        lastStableRef.current.centerX = readLaneCenterX(element);
      }
    };
    measure();
    const observed: Element[] = [element, probe, htmlPreviewProbe, detailsCardProbe];
    if (findBar) observed.push(findBar);
    if (timelineElement) observed.push(timelineElement);
    const stopObserving = observeResize(observed, measure);
    const stopObservingComposer = composerOverlayElement
      ? observeResize([composerOverlayElement], () => {
          store
            .getState()
            .setComposerHeight(
              composerOverlayElement.getBoundingClientRect().height,
              rightPanelOpen,
            );
        })
      : null;
    return () => {
      disposed = true;
      stopObserving();
      stopObservingComposer?.();
    };
  }, [store, composerOverlayElement, timelineElement, detailsCardTopInset, rightPanelOpen]);
  const detailsCardInlineOpen = useRightPanelStore((state) =>
    threadRef === null
      ? false
      : selectThreadPanelOpen(state.threadPanelVisibilityByThreadKey, threadRef, "inline"),
  );
  // Only toggling the card animates the lane: resizes and drags would trail the pointer,
  // and a thread switch has nothing to slide from.
  const laneThreadKey = threadRef === null ? null : scopedThreadKey(threadRef);
  const [laneSlide, setLaneSlide] = useState({
    threadKey: laneThreadKey,
    open: detailsCardInlineOpen,
    sliding: false,
  });
  if (laneSlide.threadKey !== laneThreadKey || laneSlide.open !== detailsCardInlineOpen) {
    setLaneSlide({
      threadKey: laneThreadKey,
      open: detailsCardInlineOpen,
      sliding: laneSlide.threadKey === laneThreadKey,
    });
  }
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the timer that ends the lane slide; a lane that does not move fires no transitionend
  useEffect(() => {
    if (!laneSlide.sliding) return;
    const timer = window.setTimeout(
      () => setLaneSlide((current) => ({ ...current, sliding: false })),
      (laneSlide.open ? CHAT_LANE_OPEN_MS : CHAT_LANE_CLOSE_MS) + 60,
    );
    return () => window.clearTimeout(timer);
  }, [laneSlide]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- smoothly glides conversation and wallpaper backdrop on the GPU compositor when the inline right panel opens or closes
  useLayoutEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    const prev = lastStableRef.current;
    const sameThread = prev !== null && prev.threadKey === laneThreadKey;
    const toggled = sameThread && prev.rightPanelOpen !== rightPanelOpen;
    if (!toggled || !panelAnimationsActive) {
      if (!panelSlidingRef.current) {
        lastStableRef.current = {
          threadKey: laneThreadKey,
          rightPanelOpen,
          centerX: readLaneCenterX(element),
        };
      }
      return;
    }
    const conversation = element.querySelector<HTMLElement>(
      ':scope > [data-workspace-area="conversation"]',
    );
    const backdrop = backdropRef.current;
    const nextCenterX = readLaneCenterX(element);
    const deltaX = prev.centerX - nextCenterX;
    lastStableRef.current = {
      threadKey: laneThreadKey,
      rightPanelOpen,
      centerX: nextCenterX,
    };
    if (!conversation || Math.abs(deltaX) < 1) return;
    panelSlidingRef.current = true;
    chatColumn?.setAttribute("data-panel-sliding", "");
    chatColumn?.setAttribute("data-glass-pause", "");
    const targets = backdrop ? [conversation, backdrop] : [conversation];
    const keyframes = [{ transform: `translateX(${deltaX}px)` }, { transform: "translateX(0px)" }];
    const timing: KeyframeAnimationOptions = {
      duration: panelAnimationDurationMs,
      easing: "ease-out",
    };
    for (const target of targets) target.style.willChange = "transform";
    const animations = targets.map((target) => target.animate(keyframes, timing));
    let disposed = false;
    const finish = () => {
      panelSlidingRef.current = false;
      chatColumn?.removeAttribute("data-panel-sliding");
      chatColumn?.removeAttribute("data-glass-pause");
      for (const target of targets) target.style.willChange = "";
      if (!disposed && lastStableRef.current)
        lastStableRef.current.centerX = readLaneCenterX(element);
      // The wallpaper can finish moving after the docked glass has reached its destination.
      if (element.ownerDocument.documentElement.hasAttribute("data-wallpaper")) {
        for (const host of element.querySelectorAll(
          '[data-slot="composer-shell"] [data-glass-host]:not([data-glass-tinted]), [data-thread-details-panel="inline"] [data-glass-host]:not([data-glass-tinted])',
        )) {
          host.dispatchEvent(new Event("glass-repaint"));
        }
      }
    };
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (!disposed) finish();
    });
    return () => {
      disposed = true;
      const interrupted = panelSlidingRef.current;
      if (animations[0]?.playState === "running") {
        lastStableRef.current = {
          threadKey: laneThreadKey,
          rightPanelOpen,
          centerX: readLaneCenterX(element),
        };
      }
      for (const animation of animations) animation.cancel();
      if (interrupted) finish();
    };
  }, [chatColumn, laneThreadKey, panelAnimationDurationMs, panelAnimationsActive, rightPanelOpen]);
  const model = resolveChatCanvasModel({
    measurements,
    detailsCardMeasurement,
    threadRef,
    preview,
    detailsCardInlineOpen,
  });
  const context = {
    container: model.container,
    lane: model.lane,
    layout: model.layout,
    previewKey: preview?.key ?? null,
    measureDetailsCard: store.getState().measureDetailsCard,
    detailsCardTopInset: model.detailsCardTopInset,
    preferredDetailsCard: model.preferredDetailsCard,
    detailsCardPlacement: model.detailsCardPlacement,
  };
  const { layout } = context;
  const frame = layout.overlapsChat ? layout.frame : null;
  const height = model.container.height;
  // A floating preview over the lower half of the chat covers the timeline's last rows.
  const previewEndInset =
    !frame || frame.y + frame.height / 2 < height / 2 ? null : Math.ceil(height - frame.y);
  const timelineContext = { previewEndInset, registerTimeline };
  const htmlPreviewLane =
    layout.htmlPreview.width > layout.chat.width
      ? {
          "--html-preview-lane-offset": `${layout.htmlPreview.left - layout.chat.left}px`,
          "--html-preview-lane-width": `${layout.htmlPreview.width}px`,
        }
      : null;
  return (
    <ChatCanvasContext value={context}>
      <div
        {...props}
        ref={elementRef}
        data-chat-canvas
        data-preview-overlaps-chat={layout.overlapsChat || undefined}
        data-lane-sliding={laneSlide.sliding ? (laneSlide.open ? "open" : "close") : undefined}
        className="relative flex min-h-0 min-w-0 flex-1 flex-col"
        style={
          {
            ...panelSlideMotionStyle,
            "--chat-timeline-gutter": `${measurements.timelineGutter}px`,
            "--chat-lane-inset-start": `${layout.chat.insetStart}px`,
            "--chat-lane-inset-end": model.chatLaneInsetEnd,
            ...htmlPreviewLane,
          } as CSSProperties
        }
      >
        {backdropHost
          ? createPortal(
              // In the column, ahead of the header: liquid glass orders its picture per parent,
              // and would otherwise paint this over the header or leave it out above the canvas.
              <div
                ref={backdropRef}
                aria-hidden
                data-chat-backdrop
                data-lane-sliding={
                  laneSlide.sliding ? (laneSlide.open ? "open" : "close") : undefined
                }
                style={
                  {
                    ...panelSlideMotionStyle,
                    "--chat-lane-inset-start": `${layout.chat.insetStart}px`,
                    "--chat-lane-inset-end": `${layout.chat.insetEnd}px`,
                  } as CSSProperties
                }
              >
                <div />
                <div />
              </div>,
              backdropHost,
            )
          : null}
        <div
          ref={widthProbeRef}
          aria-hidden
          className="pointer-events-none invisible absolute h-0 w-(--chat-content-max-width) min-w-[40rem] box-content ps-3 sm:ps-12"
        />
        <div
          ref={htmlPreviewWidthProbeRef}
          aria-hidden
          className="pointer-events-none invisible absolute h-0 w-(--html-preview-max-width)"
        />
        <div
          ref={detailsCardWidthProbeRef}
          aria-hidden
          className="pointer-events-none invisible absolute h-0 w-(--thread-details-panel-width)"
        />
        <ChatCanvasTimelineContext value={timelineContext}>{children}</ChatCanvasTimelineContext>
      </div>
    </ChatCanvasContext>
  );
}
