import { createElement, useLayoutEffect, useRef } from "react";

import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";

interface Edge {
  readonly stiffness: number;
  readonly damping: number;
}
/** Both edges of the thumb, in px from its frame's top, with their velocities in px/s. */
interface Edges {
  top: number;
  bottom: number;
  topVelocity: number;
  bottomVelocity: number;
}

// The front edge runs a fast spring and the back edge a slow one, so the thumb stretches toward
// the new item and then gathers in behind it.
const LEAD: Edge = { stiffness: 784, damping: 48.2 };
const TRAIL: Edge = { stiffness: 289, damping: 29.2 };
const CHOSEN = "[data-glide-chosen]";
// Fading clones of removed rows keep the mark; they are inert and hidden from assistive tech.
const isLive = (element: Element) => !element.closest('[inert], [aria-hidden="true"]');
const STEPS_PER_SECOND = 240;
const STEPS_PER_FRAME = 4;
const FRAME_MS = (1000 * STEPS_PER_FRAME) / STEPS_PER_SECOND;

/**
 * Runs both springs to rest once and keeps one sample per 60 Hz frame. The samples become
 * keyframes, so the glide plays on the compositor and a busy main thread cannot stall it.
 */
function trajectory(from: Edges, top: number, bottom: number, topEdge: Edge, bottomEdge: Edge) {
  const h = 1 / STEPS_PER_SECOND;
  const state = { ...from };
  const frames: Edges[] = [{ ...state }];
  for (let step = 1; step <= STEPS_PER_SECOND * 2; step += 1) {
    state.topVelocity +=
      (-topEdge.stiffness * (state.top - top) - topEdge.damping * state.topVelocity) * h;
    state.top += state.topVelocity * h;
    state.bottomVelocity +=
      (-bottomEdge.stiffness * (state.bottom - bottom) -
        bottomEdge.damping * state.bottomVelocity) *
      h;
    state.bottom += state.bottomVelocity * h;
    const settled =
      Math.abs(state.top - top) < 0.05 &&
      Math.abs(state.bottom - bottom) < 0.05 &&
      Math.abs(state.topVelocity) < 1 &&
      Math.abs(state.bottomVelocity) < 1;
    if (settled) break;
    if (step % STEPS_PER_FRAME === 0) frames.push({ ...state });
  }
  frames.push({ top, bottom, topVelocity: 0, bottomVelocity: 0 });
  return frames;
}

/** Where a running glide stands `elapsed` ms in, so a new target keeps its momentum. */
function edgesAt(frames: readonly Edges[], elapsed: number): Edges {
  const position = Math.max(0, elapsed / FRAME_MS);
  const index = Math.floor(position);
  const a = frames[Math.min(index, frames.length - 1)]!;
  const b = frames[Math.min(index + 1, frames.length - 1)]!;
  const t = position - index;
  const mix = (x: number, y: number) => x + (y - x) * t;
  return {
    top: mix(a.top, b.top),
    bottom: mix(a.bottom, b.bottom),
    topVelocity: mix(a.topVelocity, b.topVelocity),
    bottomVelocity: mix(a.bottomVelocity, b.bottomVelocity),
  };
}

/** Animations moving the item or a wrapper of it, such as a list's reorder FLIP. */
function runningAnimations(item: Element, box: Element) {
  const found: Animation[] = [];
  for (let node: Element | null = item; node && node !== box; node = node.parentElement) {
    for (const animation of node.getAnimations()) {
      if (animation.playState === "running") found.push(animation);
    }
  }
  return found;
}

/**
 * The chosen item's own shadow (a theme may lift the selected row with one), read with the thumb
 * off so the shadow travels on the thumb instead of appearing on the row at once.
 */
function borrowShadow(thumb: HTMLElement, item: Element, box: HTMLElement) {
  const on = box.dataset.glideOn !== undefined;
  if (on) delete box.dataset.glideOn;
  const shadow = getComputedStyle(item).boxShadow;
  if (on) box.dataset.glideOn = "";
  thumb.style.boxShadow = shadow === "none" ? "" : shadow;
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
function createGlide(thumb: HTMLElement, observeStyle: boolean) {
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
      : { top: rest!.top, bottom: rest!.bottom, topVelocity: 0, bottomVelocity: 0 };
    const down = top >= from.top;
    const frames = trajectory(from, top, bottom, down ? TRAIL : LEAD, down ? LEAD : TRAIL);
    const height = Math.max(1, bottom - top);
    // The resting box is the target; the keyframes squeeze and stretch it from the top edge.
    settle(top, bottom);
    const animation = thumb.animate(
      frames.map((frame) => ({
        transform: `translateY(${frame.top}px) scaleY(${Math.max(0.01, (frame.bottom - frame.top) / height)})`,
      })),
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
    const chosen = Array.from(box?.querySelectorAll(CHOSEN) ?? []).filter(isLive);
    const item = chosen.length === 1 ? chosen[0] : undefined;
    if (!box || !(frameElement instanceof HTMLElement)) return hide();
    if (!(item instanceof HTMLElement) || item.offsetHeight === 0) {
      // A navigation can clear the old choice a render before it marks the new one; wait for it
      // so the thumb glides over instead of fading out and back in.
      if (visible && !hideTimer) hideTimer = view.setTimeout(hide, 150);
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
    const keyChanged = wantedKey !== placedKey;
    // Nothing moved: leave a glide under way alone.
    if (visible && !keyChanged && rest?.top === top && rest.bottom === bottom) return;
    // The new choice has not reached the DOM yet; keep the glide for when it does.
    if (keyChanged && item === placedItem && rest?.top === top) return;
    // The chosen row is sliding to its new place (a reorder). Hand the fill back to the row until
    // it lands, since the thumb cannot follow a transform it does not own.
    const moving = !keyChanged && visible ? runningAnimations(item, box) : [];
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
    // A focus ring is the row's own, not part of its surface.
    if (item !== placedItem && !item.matches(":focus-visible")) borrowShadow(thumb, item, box);
    placedKey = wantedKey;
    placedItem = item;
    const glide =
      visible &&
      keyChanged &&
      rest !== null &&
      !view.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (glide) glideTo(top, bottom);
    else settle(top, bottom);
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
  const rows = new MutationObserver(onMutations);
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
}) {
  const thumbRef = useRef<HTMLElement>(null);
  const glideRef = useRef<ReturnType<typeof createGlide> | null>(null);
  const observeStyle = props.observeStyle ?? false;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Owns the observers and animations that keep the thumb on its scope's chosen item while mounted.
  useLayoutEffect(() => {
    const thumb = thumbRef.current;
    if (!thumb) return;
    const glide = createGlide(thumb, observeStyle);
    glideRef.current = glide;
    return () => {
      glide.dispose();
      glideRef.current = null;
    };
  }, [observeStyle, thumbRef, glideRef]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hands a new choice to the DOM-driven glide before paint, so it springs from where the thumb stood.
  useLayoutEffect(() => {
    glideRef.current?.choose(props.chosenKey, props.disabled ?? false);
  }, [props.chosenKey, props.disabled, glideRef]);
  // oxlint-disable-next-line react/refs -- Hands the ref object to createElement; render never reads it.
  return createElement(props.as ?? "span", {
    ref: thumbRef,
    "aria-hidden": true,
    "data-hidden": "",
    className: cn(
      "pointer-events-none absolute top-0 left-0 origin-top transition-opacity duration-150 data-hidden:opacity-0 data-instant:transition-none motion-reduce:transition-none",
      props.className,
    ),
  });
}
