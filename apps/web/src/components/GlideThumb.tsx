import { createElement, useLayoutEffect, useRef } from "react";

import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";

interface Edge {
  readonly stiffness: number;
  readonly damping: number;
}
interface Spring {
  x: number;
  v: number;
  to: number;
  edge: Edge;
}

// The front edge runs a fast spring and the back edge a slow one, so the thumb stretches toward
// the new item and then gathers in behind it.
const LEAD: Edge = { stiffness: 784, damping: 48.2 };
const TRAIL: Edge = { stiffness: 289, damping: 29.2 };
const CHOSEN = "[data-glide-chosen]";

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

/** Springs the thumb's two edges on animation frames while they move; idle, it schedules nothing. */
function createGlide(thumb: HTMLElement, observeStyle: boolean) {
  let top: Spring | null = null;
  let bottom: Spring | null = null;
  let frame = 0;
  let last = 0;
  let visible = false;
  let wantedKey: string | null = null;
  let placedKey: string | null = null;
  let placedItem: Element | null = null;
  let disabled = false;
  let hideTimer = 0;
  const scope = (): HTMLElement | null =>
    thumb.closest<HTMLElement>("[data-glide-scope]") ?? thumb.parentElement;

  const draw = () => {
    if (!top || !bottom) return;
    thumb.style.transform = `translateY(${top.x}px)`;
    thumb.style.height = `${Math.max(0, bottom.x - top.x)}px`;
  };
  const step = (now: number) => {
    const dt = Math.min(0.5, Math.max(0.001, (now - last) / 1000));
    last = now;
    const steps = Math.ceil(dt * 240);
    const h = dt / steps;
    let moving = false;
    for (const spring of [top, bottom]) {
      if (!spring) continue;
      for (let index = 0; index < steps; index += 1) {
        spring.v +=
          (-spring.edge.stiffness * (spring.x - spring.to) - spring.edge.damping * spring.v) * h;
        spring.x += spring.v * h;
      }
      if (Math.abs(spring.x - spring.to) < 0.05 && Math.abs(spring.v) < 1) {
        spring.x = spring.to;
        spring.v = 0;
      } else moving = true;
    }
    draw();
    frame = moving ? requestAnimationFrame(step) : 0;
  };
  const hide = () => {
    clearTimeout(hideTimer);
    hideTimer = 0;
    visible = false;
    thumb.dataset.hidden = "";
    delete scope()?.dataset.glide;
  };

  const place = () => {
    const box = scope();
    const frameElement = thumb.offsetParent;
    const chosen = box?.querySelectorAll(CHOSEN) ?? [];
    const item = chosen.length === 1 ? chosen[0] : undefined;
    if (disabled || !box || !(frameElement instanceof HTMLElement)) return hide();
    if (!(item instanceof HTMLElement) || item.offsetHeight === 0) {
      // A navigation can clear the old choice a render before it marks the new one; wait for it
      // so the thumb glides over instead of fading out and back in.
      if (visible && !hideTimer) hideTimer = window.setTimeout(hide, 150);
      return;
    }
    clearTimeout(hideTimer);
    hideTimer = 0;
    const itemOffset = offsetWithin(item, box);
    const frameOffset =
      offsetWithin(frameElement, box) ?? (frameElement === box ? { top: 0, left: 0 } : null);
    let start: number;
    let left: number;
    if (itemOffset && frameOffset) {
      start = itemOffset.top - frameOffset.top;
      left = itemOffset.left - frameOffset.left;
    } else {
      const rect = item.getBoundingClientRect();
      const frameRect = frameElement.getBoundingClientRect();
      start = rect.top - frameRect.top - frameElement.clientTop + frameElement.scrollTop;
      left = rect.left - frameRect.left - frameElement.clientLeft + frameElement.scrollLeft;
    }
    const end = start + item.offsetHeight;
    thumb.style.left = `${left}px`;
    thumb.style.width = `${item.offsetWidth}px`;
    const keyChanged = wantedKey !== placedKey;
    // Nothing moved: leave a glide under way alone.
    if (visible && !keyChanged && top?.to === start && bottom?.to === end) return;
    // The new choice has not reached the DOM yet; keep the glide for when it does.
    if (keyChanged && item === placedItem && top?.to === start) return;
    placedKey = wantedKey;
    placedItem = item;
    const glide =
      visible &&
      keyChanged &&
      top !== null &&
      bottom !== null &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (glide && top && bottom) {
      const down = start >= top.to;
      Object.assign(top, { to: start, edge: down ? TRAIL : LEAD });
      Object.assign(bottom, { to: end, edge: down ? LEAD : TRAIL });
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(step);
      }
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      top = { x: start, v: 0, to: start, edge: TRAIL };
      bottom = { x: end, v: 0, to: end, edge: LEAD };
      draw();
    }
    visible = true;
    delete thumb.dataset.hidden;
    box.dataset.glide = "";
  };

  const box = scope();
  const stopResize = box ? observeResize(box, () => place()) : () => {};
  const mutations = new MutationObserver((records) => {
    if (records.some((record) => record.target !== thumb)) place();
  });
  if (box) {
    mutations.observe(box, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: observeStyle ? ["data-glide-chosen", "style"] : ["data-glide-chosen"],
    });
  }
  return {
    choose(key: string | null, off: boolean) {
      wantedKey = key;
      disabled = off;
      place();
    },
    dispose() {
      cancelAnimationFrame(frame);
      clearTimeout(hideTimer);
      stopResize();
      mutations.disconnect();
      delete box?.dataset.glide;
    },
  };
}

/**
 * A raised fill under the one `[data-glide-chosen]` item of its scope (the nearest
 * `[data-glide-scope]`, else its parent). A new `chosenKey` springs it to the new item; a layout
 * change moves it at once. While it is placed the scope carries `data-glide`, which clears the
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
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Owns the observers and spring frames that keep the thumb on its scope's chosen item while mounted.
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
      "pointer-events-none absolute top-0 left-0 transition-opacity duration-150 data-hidden:opacity-0 motion-reduce:transition-none",
      props.className,
    ),
  });
}
