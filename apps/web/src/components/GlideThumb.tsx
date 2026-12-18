import { useLayoutEffect, useRef, type ReactNode } from "react";

import { type Edges, edgesAt, FRAME_MS, trajectory } from "~/lib/edgeSpring";
import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";

const CHOSEN = "[data-glide-chosen]";
// Fading clones of removed rows keep the mark; they are inert and hidden from assistive tech.
const isLive = (element: Element) => !element.closest('[inert], [aria-hidden="true"]');

/** Animations moving the item or a wrapper of it, such as a list's reorder FLIP. */
function runningAnimations(item: Element, box: Element) {
  const found: Animation[] = [];
  for (let node: Element | null = item; node && node !== box; node = node.parentElement) {
    for (const animation of node.getAnimations()) {
      if (
        animation.playState === "running" &&
        animation.effect instanceof KeyframeEffect &&
        animation.effect.getKeyframes().some((frame) => "transform" in frame)
      ) {
        found.push(animation);
      }
    }
  }
  return found;
}

/** Layout offsets ignore transforms, so a popup still scaling in measures at its final size. */
function offsetWithin(element: Element, root: Element) {
  let top = 0;
  let left = 0;
  let node: Element | null = element;
  while (node instanceof HTMLElement && node !== root) {
    top += node.offsetTop;
    left += node.offsetLeft;
    node = node.offsetParent;
  }
  return node === root ? { top, left } : null;
}

/**
 * Keeps the thumb on its scope's chosen item. Layout reads happen at most once a frame, and a
 * glide costs one trajectory up front; while it plays, no script runs.
 */
function createGlide(
  thumb: HTMLElement,
  observeStyle: boolean,
  stretchBy: "scale" | "height",
  matchCorners: boolean,
  onMove: () => void,
) {
  let rest: { top: number; bottom: number } | null = null;
  let motion: { animation: Animation; frames: Edges[] } | null = null;
  let visible = false;
  let wantedKey: string | null = null;
  let placedKey: string | null = null;
  let placedItem: Element | null = null;
  let disabled = false;
  let hideTimer = 0;
  let pending = 0;
  let yielding = false;
  // A popped-out picker runs in another window, whose frames and media queries are its own.
  const view = thumb.ownerDocument.defaultView ?? window;
  const scope = (): HTMLElement | null =>
    thumb.closest<HTMLElement>("[data-glide-scope]") ?? thumb.parentElement;

  const stop = () => {
    motion?.animation.cancel();
    motion = null;
  };
  const settle = (top: number, bottom: number) => {
    stop();
    thumb.style.transform = `translateY(${top}px)`;
    thumb.style.height = `${Math.max(0, bottom - top)}px`;
  };
  const glideTo = (top: number, bottom: number) => {
    const running = motion;
    const elapsed = Number(running?.animation.currentTime ?? 0);
    const from: Edges = running
      ? edgesAt(running.frames, elapsed)
      : { start: rest!.top, end: rest!.bottom, startVelocity: 0, endVelocity: 0 };
    const frames = trajectory(from, top, bottom);
    const height = Math.max(1, bottom - top);
    // The resting box is the target; the keyframes squeeze and stretch it from the top edge.
    settle(top, bottom);
    const animation = thumb.animate(
      frames.map((frame) =>
        stretchBy === "height"
          ? {
              transform: `translateY(${frame.start}px)`,
              height: `${Math.max(0, frame.end - frame.start)}px`,
            }
          : {
              transform: `translateY(${frame.start}px) scaleY(${Math.max(0.01, (frame.end - frame.start) / height)})`,
            },
      ),
      { duration: (frames.length - 1) * FRAME_MS, easing: "linear" },
    );
    const current = { animation, frames };
    motion = current;
    animation.onfinish = () => {
      if (motion === current) motion = null;
    };
  };
  const hide = () => {
    view.clearTimeout(hideTimer);
    hideTimer = 0;
    visible = false;
    thumb.dataset.hidden = "";
    delete scope()?.dataset.glideOn;
  };

  const place = () => {
    if (disabled || yielding) return disabled ? hide() : undefined;
    const box = scope();
    const frameElement = thumb.offsetParent;
    const marked = Array.from(box?.querySelectorAll(CHOSEN) ?? []);
    const chosen = marked.filter(isLive);
    const item = chosen.length === 1 ? chosen[0] : undefined;
    if (!box || !(frameElement instanceof HTMLElement)) return hide();
    if (!(item instanceof HTMLElement) || item.offsetHeight === 0) {
      if (visible && marked.length > chosen.length) {
        // The row is leaving as a fading clone that carries its own fill; the thumb goes with it.
        thumb.dataset.instant = "";
        hide();
      } else if (visible && !hideTimer) {
        // A navigation can clear the old choice a render before it marks the new one; wait for it
        // so the thumb glides over instead of fading out and back in.
        hideTimer = view.setTimeout(hide, 150);
      }
      return;
    }
    view.clearTimeout(hideTimer);
    hideTimer = 0;
    const itemOffset = offsetWithin(item, box);
    const frameOffset =
      offsetWithin(frameElement, box) ?? (frameElement === box ? { top: 0, left: 0 } : null);
    let top: number;
    let left: number;
    if (itemOffset && frameOffset) {
      top = itemOffset.top - frameOffset.top;
      left = itemOffset.left - frameOffset.left;
    } else {
      const rect = item.getBoundingClientRect();
      const frameRect = frameElement.getBoundingClientRect();
      top = rect.top - frameRect.top - frameElement.clientTop + frameElement.scrollTop;
      left = rect.left - frameRect.left - frameElement.clientLeft + frameElement.scrollLeft;
    }
    const bottom = top + item.offsetHeight;
    thumb.style.left = `${left}px`;
    thumb.style.width = `${item.offsetWidth}px`;
    if (matchCorners) thumb.style.borderRadius = view.getComputedStyle(item).borderRadius;
    const keyChanged = wantedKey !== placedKey;
    // The chosen row is sliding to its place (a reorder, or rows riding a scroll the list clamped,
    // which leaves its offset as it was). Hand the fill back to the row until it lands, since the
    // thumb cannot follow a transform it does not own.
    const moving =
      keyChanged || frameElement.hasAttribute("data-glide-follow")
        ? []
        : runningAnimations(item, box);
    if (moving.length > 0) {
      yielding = true;
      stop();
      thumb.dataset.instant = "";
      hide();
      void Promise.allSettled(moving.map((animation) => animation.finished)).then(() => {
        yielding = false;
        schedule();
      });
      return;
    }
    // Nothing moved: leave a glide under way alone.
    if (visible && !keyChanged && rest?.top === top && rest.bottom === bottom) return;
    // The new choice has not reached the DOM yet; keep the glide for when it does.
    if (keyChanged && item === placedItem && rest?.top === top) return;
    placedKey = wantedKey;
    placedItem = item;
    const glide =
      visible &&
      keyChanged &&
      rest !== null &&
      // Glass drawn on a thumb stretched across a long list would need a canvas just as tall.
      !(stretchBy === "height" && Math.abs(top - rest.top) > view.innerHeight) &&
      !view.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (glide) glideTo(top, bottom);
    else settle(top, bottom);
    onMove();
    rest = { top, bottom };
    visible = true;
    delete thumb.dataset.hidden;
    box.dataset.glideOn = "";
    // Back from yielding: swap with the row's own fill in one frame, then fade normally again.
    if (thumb.dataset.instant !== undefined) {
      view.requestAnimationFrame(() => delete thumb.dataset.instant);
    }
  };
  // Observers fire in bursts during a render; one read per frame, before it paints, covers them.
  const schedule = () => {
    if (!pending) {
      pending = view.requestAnimationFrame(() => {
        pending = 0;
        place();
      });
    }
  };

  const box = scope();
  const stopResize = box ? observeResize(box, schedule) : () => {};
  const onMutations = (records: MutationRecord[]) => {
    if (records.some((record) => record.target !== thumb)) schedule();
  };
  // Choices and text anywhere below (a title that wraps moves the rows under it), and rows
  // coming, going or reordering in the scope or its `[data-glide-rows]` list.
  const marks = new MutationObserver(onMutations);
  // The sidebar starts the wrapper slide in a layout effect. Place its resting fill before
  // the first paint, even when the list changed inside an animation frame.
  const rows = new MutationObserver(
    thumb.parentElement?.hasAttribute("data-glide-follow") ? place : onMutations,
  );
  if (box) {
    marks.observe(box, {
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: observeStyle ? ["data-glide-chosen", "style"] : ["data-glide-chosen"],
    });
    for (const list of [box, ...box.querySelectorAll("[data-glide-rows]")]) {
      rows.observe(list, { childList: true });
    }
  }
  return {
    choose(key: string | null, off: boolean) {
      wantedKey = key;
      disabled = off;
      place();
    },
    dispose() {
      stop();
      view.cancelAnimationFrame(pending);
      view.clearTimeout(hideTimer);
      stopResize();
      marks.disconnect();
      rows.disconnect();
      delete box?.dataset.glideOn;
    },
  };
}

/**
 * A raised fill under the one `[data-glide-chosen]` item of its scope (the nearest
 * `[data-glide-scope]`, else its parent). A new `chosenKey` springs it to the new item; a layout
 * change moves it at once. While it is placed the scope carries `data-glide-on`, which clears the
 * chosen item's own fill (index.css). Chosen items must sit above it (positioned, later in order).
 */
export function GlideThumb(props: {
  chosenKey: string | null;
  disabled?: boolean;
  /** Also follow `style` changes, for virtualized lists that position their rows inline. */
  observeStyle?: boolean;
  as?: "span" | "li" | "div";
  className?: string;
  /** Drawn on the thumb, such as glass. */
  children?: ReactNode;
  /** Called on the thumb whenever it jumps or starts to glide, for glass that must follow it. */
  onMove?: (thumb: HTMLElement) => void;
  /** How a glide squeezes and stretches the thumb: `height` keeps what is drawn on it (glass) undistorted. */
  stretchBy?: "scale" | "height";
  /** Take the chosen item's corners, for a scope whose items are not all rounded alike. */
  matchCorners?: boolean;
}) {
  const thumbRef = useRef<HTMLSpanElement & HTMLLIElement & HTMLDivElement>(null);
  const glideRef = useRef<ReturnType<typeof createGlide> | null>(null);
  const choiceRef = useRef<{ key: string | null; off: boolean } | null>(null);
  const observeStyle = props.observeStyle ?? false;
  const onMove = props.onMove;
  const stretchBy = props.stretchBy ?? "scale";
  const matchCorners = props.matchCorners ?? false;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Owns the observers and animations that keep the thumb on its scope's chosen item while mounted.
  useLayoutEffect(() => {
    const thumb = thumbRef.current;
    if (!thumb) return;
    const glide = createGlide(thumb, observeStyle, stretchBy, matchCorners, () => onMove?.(thumb));
    glideRef.current = glide;
    // A glide made again for new options picks up the choice the last one had.
    if (choiceRef.current) glide.choose(choiceRef.current.key, choiceRef.current.off);
    return () => {
      glide.dispose();
      glideRef.current = null;
    };
  }, [observeStyle, stretchBy, matchCorners, onMove, thumbRef, glideRef, choiceRef]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hands a new choice to the DOM-driven glide before paint, so it springs from where the thumb stood.
  useLayoutEffect(() => {
    choiceRef.current = { key: props.chosenKey, off: props.disabled ?? false };
    glideRef.current?.choose(choiceRef.current.key, choiceRef.current.off);
  }, [props.chosenKey, props.disabled, glideRef, choiceRef]);
  const Tag = props.as ?? "span";
  return (
    <Tag
      ref={thumbRef}
      aria-hidden
      data-hidden=""
      className={cn(
        "pointer-events-none absolute top-0 left-0 origin-top transition-opacity duration-150 data-hidden:opacity-0 data-instant:transition-none motion-reduce:transition-none",
        props.className,
      )}
    >
      {props.children}
    </Tag>
  );
}
