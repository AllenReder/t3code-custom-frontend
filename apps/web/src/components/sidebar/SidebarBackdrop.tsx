import { useLayoutEffect, useRef } from "react";

import { observeResize } from "~/lib/observeResize";

import { type Band, bandMask, bandsOf, clipInsetOf } from "./SidebarBackdrop.logic";

const ROWS = '[data-sidebar-row], [role="option"]';

/**
 * The sidebar list's wallpaper blur, drawn only behind its rows: one band per run of rows, each
 * fading out beyond its ends, and runs closer than two fades merged into one. It sits outside the
 * scrolling viewport (see ScrollArea's `backdrop`), reaching past it by its fade (my-frontend.css).
 */
export function SidebarBackdrop() {
  const ref = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Masks the blur to where the list's rows are, following their layout and the list's scroll.
  useLayoutEffect(() => {
    const layer = ref.current;
    const viewport = layer?.parentElement?.querySelector<HTMLElement>(
      ":scope > [data-slot=scroll-area-viewport]",
    );
    if (!layer || !viewport) return;
    // Runs of rows in the list's content, px from its top: read only when rows change, not on scroll.
    let runs: Band[] = [];
    let stale = true;
    let frame = 0;
    let shownMask = "";
    // Returns whether rows are still animating, so the bands follow them frame by frame.
    const measure = (fade: number) => {
      const origin = viewport.getBoundingClientRect().top - viewport.scrollTop;
      const moving = viewport
        .getAnimations({ subtree: true })
        .filter(
          (animation) =>
            animation.playState === "running" &&
            animation.effect?.getComputedTiming().endTime !== Infinity,
        );
      // A row revealed from the bottom (a shelf opening) is clipped, so it counts only where shown.
      const clips = new Map<Element, Band>();
      for (const animation of moving) {
        const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
        if (!target || clips.has(target)) continue;
        const box = target.getBoundingClientRect();
        const inset = clipInsetOf(getComputedStyle(target).clipPath, box.height);
        if (!inset) continue;
        clips.set(target, {
          top: box.top + inset.top - origin,
          bottom: box.bottom - inset.bottom - origin,
        });
      }
      const rows = Array.from(viewport.querySelectorAll(ROWS), (row) => {
        // A thread's list item skips laying out its row while offscreen; its own box is cheap.
        const box = (row.closest("[data-thread-item]") ?? row).getBoundingClientRect();
        let top = box.top - origin;
        let bottom = box.bottom - origin;
        for (const [target, shown] of clips) {
          if (!target.contains(row)) continue;
          top = Math.max(top, shown.top);
          bottom = Math.min(bottom, shown.bottom);
        }
        return { top, bottom };
      })
        .filter((row) => row.bottom > row.top)
        .toSorted((a, b) => a.top - b.top);
      runs = bandsOf(rows, 2 * fade);
      return moving.length > 0;
    };
    const paint = () => {
      frame = 0;
      // Hidden (no wallpaper, or no sidebar blur): nothing to mask until it shows and resizes.
      if (layer.offsetHeight === 0) return;
      const fade = viewport.offsetTop - layer.offsetTop;
      if (stale) {
        // Cleared first so a measure that finds rows animating can ask for the next frame.
        stale = false;
        if (measure(fade)) schedule(true);
      }
      const shift = fade - viewport.scrollTop;
      const bands = runs.map((run) => ({ top: run.top + shift, bottom: run.bottom + shift }));
      const mask = bandMask(bands, { top: fade, bottom: fade + viewport.clientHeight }, fade);
      if (mask === shownMask) return;
      shownMask = mask;
      layer.style.maskImage = mask;
    };
    const schedule = (remeasure: boolean) => {
      if (remeasure) stale = true;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onScroll = () => schedule(false);
    const onChange = () => schedule(true);
    const stopResizes = [layer, viewport, ...viewport.children].map((element) =>
      observeResize(element, onChange),
    );
    // Rows coming, going or reordering; not what changes inside one (a title, a status).
    const mutations = new MutationObserver((records) => {
      const inRow = (node: Node) => node instanceof Element && node.closest(ROWS) !== null;
      if (!records.every((record) => inRow(record.target))) onChange();
    });
    mutations.observe(viewport, { childList: true, subtree: true });
    viewport.addEventListener("scroll", onScroll, { passive: true });
    paint();
    return () => {
      cancelAnimationFrame(frame);
      for (const stop of stopResizes) stop();
      mutations.disconnect();
      viewport.removeEventListener("scroll", onScroll);
    };
  }, []);
  return <div ref={ref} aria-hidden data-sidebar-backdrop="" />;
}
