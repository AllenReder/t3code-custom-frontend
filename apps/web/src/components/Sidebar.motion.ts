/** `still` jumps, `rows` slides rows into place, `shelf` opens or closes a shelf. */
export type SidebarListMotionPass = "still" | "rows" | "shelf";
const motionTimings = {
  rows: { duration: 150, easing: "ease-out" },
  // The CSS token --ease-drawer, repeated since keyframes take a literal.
  shelf: { duration: 400, easing: "cubic-bezier(0.32, 0.72, 0, 1)" },
};
type MotionTiming = (typeof motionTimings)[keyof typeof motionTimings];
type Cut = { from: number; to: number };

/**
 * `start` to `end`, with the row cut from the bottom by `cut` px moving linearly between its ends.
 * Chrome 152 composites clip-path animations and gets two cases wrong there: px insets are read
 * as device pixels, and insets past the box clip too little. So the cut is a percentage held
 * inside the row, with a keyframe where it reaches either edge to keep it linear.
 */
function cutFrames(start: Keyframe, end: Keyframe, cut: Cut | null, height: number): Keyframe[] {
  if (!cut) return [start, end];
  const inset = (px: number) =>
    `inset(-8px -8px ${(Math.min(Math.max(px, 0), height) / height) * 100}%)`;
  const edges = [0, height]
    .map((edge) => (edge - cut.from) / (cut.to - cut.from))
    .filter((offset) => offset > 0 && offset < 1)
    .toSorted((a, b) => a - b)
    .map((offset) => ({ offset, clipPath: inset(cut.from + (cut.to - cut.from) * offset) }));
  return [
    { ...start, offset: 0, clipPath: inset(cut.from) },
    ...edges,
    { ...end, offset: 1, clipPath: inset(cut.to) },
  ];
}
const rowTravel = (height: number) => Math.min(height, 40);
// Fades clone removed rows and animate clones and entries; intervening layout reads force reflows.
const MAX_FADED_ROWS_PER_UPDATE = 40;

type RowPosition = {
  top: number;
  left: number;
  width: number;
  height: number;
  section: string | undefined;
};

// Starting or finishing a run can carry a row across the whole list, so it fades out at its old
// place and in at its new one instead of sliding.
const crossesWorking = (from: RowPosition, to: RowPosition) =>
  from.section !== to.section && (from.section === "working" || to.section === "working");

type RunExtent = { top: number; bottom: number };

/** Each node of a run of consecutive entering (or exiting) rows maps to the run's shared extent. */
function runExtents(
  order: readonly HTMLElement[],
  rows: ReadonlyMap<HTMLElement, RowPosition>,
  retained: (node: HTMLElement) => boolean,
) {
  const extents = new Map<HTMLElement, RunExtent>();
  let run: RunExtent | null = null;
  for (const node of order) {
    if (retained(node)) {
      run = null;
      continue;
    }
    const { top, height } = rows.get(node)!;
    if (height === 0) continue;
    if (run) run.bottom = top + height;
    else run = { top, bottom: top + height };
    extents.set(node, run);
  }
  return extents;
}

function progress(animation: Animation) {
  return animation.playState === "finished"
    ? 1
    : (animation.effect?.getComputedTiming().progress ?? 0);
}

/** Position the list so all direct children's offsetTop share an origin. */
export function createSidebarListMotion(parent: HTMLUListElement) {
  let positions: Map<HTMLElement, RowPosition> | null = null;
  let disposed = false;
  const reducedMotion = parent.ownerDocument.defaultView?.matchMedia(
    "(prefers-reduced-motion: reduce)",
  );
  const glass = parent.parentElement?.querySelector<HTMLElement>(
    ":scope > div > [data-glide-follow]",
  );
  const running = new Map<
    HTMLElement,
    { animation: Animation; offset: number; glassSlide: Animation | undefined }
  >();
  const entering = new Map<
    HTMLElement,
    { animation: Animation; opacity: number; cut: Cut | null }
  >();
  const exiting = new Map<
    HTMLElement,
    {
      animation: Animation;
      key: string | undefined;
      top: number;
      travel: number;
      opacity: number;
      cut: Cut | null;
    }
  >();
  let released: { tops: Map<HTMLElement, number>; scrollTop: number } | null = null;
  const scroller = parent.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
  const originalPaddingBottom = parent.style.paddingBottom;
  let releasePadding = 0;
  let scrollTop = scroller?.scrollTop ?? 0;
  const setReleasePadding = (padding: number) => {
    releasePadding = padding;
    parent.style.paddingBottom = padding > 0 ? `${padding}px` : originalPaddingBottom;
  };
  const trimReleasePadding = () => {
    if (!scroller || releasePadding === 0) return;
    const top = scroller.scrollTop;
    const kept = releasePadding - (scroller.scrollHeight - scroller.clientHeight - top);
    // A short list fills the viewport, so padding shrinks its free space before it adds scroll
    // range and leaves no spare to measure. Keep it only while the position still needs it.
    setReleasePadding(0);
    if (top > scroller.scrollHeight - scroller.clientHeight) {
      setReleasePadding(kept);
      scroller.scrollTop = top;
    }
  };
  const trackScroll = () => {
    const nextTop = scroller?.scrollTop ?? 0;
    if (nextTop < scrollTop) trimReleasePadding();
    scrollTop = nextTop;
  };
  scroller?.addEventListener("scroll", trackScroll, { passive: true });

  const remainingOffset = (node: HTMLElement) => {
    const current = running.get(node);
    return current ? current.offset * (1 - progress(current.animation)) : 0;
  };
  const clearFades = () => {
    for (const entry of entering.values()) entry.animation.cancel();
    for (const exit of exiting.values()) exit.animation.cancel();
    for (const node of exiting.keys()) node.remove();
    entering.clear();
    exiting.clear();
  };
  const rowKey = (node: HTMLElement) =>
    node.dataset.threadItem ??
    node.querySelector<HTMLElement>("[data-sidebar-row]")?.dataset.sidebarRow;
  const fadeOut = (
    node: HTMLElement,
    position: RowPosition,
    travel: number,
    shift: number,
    timing: MotionTiming,
    run: RunExtent | undefined,
  ) => {
    if (position.height === 0) return;
    const clone = node.cloneNode(true) as HTMLElement;
    for (const element of [clone, ...clone.querySelectorAll("*")]) {
      for (const attribute of Array.from(element.attributes)) {
        if (
          (attribute.name === "id" && element.namespaceURI !== "http://www.w3.org/2000/svg") ||
          attribute.name === "data-thread-item" ||
          attribute.name === "data-thread-selection-safe" ||
          attribute.name === "data-testid"
        ) {
          element.removeAttribute(attribute.name);
        }
      }
    }
    clone.setAttribute("aria-hidden", "true");
    clone.inert = true;
    const top = position.top + remainingOffset(node) + shift;
    Object.assign(clone.style, {
      position: "absolute",
      top: `${top}px`,
      left: `${position.left}px`,
      width: `${position.width}px`,
      height: `${position.height}px`,
      margin: "0",
      boxSizing: "border-box",
      contentVisibility: "visible",
      transform: "none",
      transition: "none",
      pointerEvents: "none",
    });
    parent.append(clone);
    const entry = entering.get(node);
    const entryProgress = entry ? progress(entry.animation) : 1;
    const bottom = position.top + position.height;
    const opacity = entry ? entry.opacity + (1 - entry.opacity) * entryProgress : 1;
    const cut = run
      ? {
          from: entry?.cut
            ? entry.cut.from + (entry.cut.to - entry.cut.from) * entryProgress
            : bottom - run.bottom,
          to: bottom - run.top,
        }
      : null;
    const animation = clone.animate(
      cutFrames(
        { opacity, transform: "translateY(0px)" },
        { opacity: 0, transform: `translateY(${travel}px)` },
        cut,
        position.height,
      ),
      timing,
    );
    exiting.set(clone, { animation, key: rowKey(node), top, travel, opacity, cut });
    animation.addEventListener(
      "finish",
      () => {
        clone.remove();
        exiting.delete(clone);
      },
      { once: true },
    );
  };

  const cancel = (node: HTMLElement) => {
    running.get(node)?.glassSlide?.cancel();
    running.get(node)?.animation.cancel();
    running.delete(node);
  };
  const suspend = () => {
    for (const node of running.keys()) cancel(node);
    clearFades();
    positions = null;
    released = null;
  };
  const move = (node: HTMLElement, offset: number, timing: MotionTiming) => {
    cancel(node);
    if (offset === 0) return;
    const frames = [{ transform: `translateY(${offset}px)` }, { transform: "translateY(0px)" }];
    const animation = node.animate(frames, timing);
    // Mirror the row on the glass wrapper in the same frame, before a scroll clamp can paint.
    const glassSlide =
      glass && node.querySelector("[data-glide-chosen]")
        ? glass.animate(frames, timing)
        : undefined;
    running.set(node, { animation, offset, glassSlide });
    animation.addEventListener(
      "finish",
      () => {
        if (running.get(node)?.animation === animation) running.delete(node);
      },
      { once: true },
    );
  };

  const measure = () =>
    new Map(
      Array.from(parent.children)
        .filter((node): node is HTMLElement => node instanceof HTMLElement && !exiting.has(node))
        .map((node) => [
          node,
          {
            top: node.offsetTop,
            left: node.offsetLeft,
            width: node.offsetWidth,
            height: node.offsetHeight,
            section: node.dataset.sidebarSection,
          },
        ]),
    );

  return {
    captureShelf() {
      positions = measure();
      scrollTop = scroller?.scrollTop ?? 0;
    },
    update(pass: SidebarListMotionPass) {
      if (disposed) return;
      // A hidden list (the closed narrow sheet stays mounted) reports zero
      // offsets, which would make the first pass after it opens animate every row.
      if (parent.getClientRects().length === 0) {
        suspend();
        return;
      }
      if (released !== null && scroller !== null) {
        // Removing drag-only overflow can clamp the viewport. Keep only the space the release
        // position needs; scrolling back up removes it without moving any visible row.
        const missing = released.scrollTop - (scroller.scrollHeight - scroller.clientHeight);
        if (missing > 0) setReleasePadding(releasePadding + missing);
        scroller.scrollTop = released.scrollTop;
      }
      trimReleasePadding();
      const next = measure();
      if (pass === "shelf" && positions) {
        // A grouped thread remounts when folding leaves just the selected thread.
        const replacements = new Map<string, HTMLElement>();
        for (const node of next.keys()) {
          if (!positions.has(node) && node.dataset.threadItem)
            replacements.set(node.dataset.threadItem, node);
        }
        if (replacements.size) {
          const previous = new Map<HTMLElement, RowPosition>();
          for (const [node, position] of positions) {
            const replacement =
              node.dataset.threadItem && replacements.get(node.dataset.threadItem);
            if (replacement && !next.has(node)) {
              previous.set(replacement, { ...position, top: position.top + remainingOffset(node) });
            } else previous.set(node, position);
          }
          positions = previous;
        }
      }
      // Rows that fade out and back in instead of moving.
      const crossed = new Set<HTMLElement>();
      let fadeCount = 0;
      if (positions !== null) {
        for (const [node, position] of positions) {
          const nextPosition = next.get(node);
          if (nextPosition !== undefined && crossesWorking(position, nextPosition)) {
            crossed.add(node);
          }
          if ((!nextPosition || crossed.has(node)) && position.height > 0) fadeCount++;
        }
        for (const [node, position] of next) {
          if ((!positions.has(node) || crossed.has(node)) && position.height > 0) fadeCount++;
        }
      }
      const kept = (node: HTMLElement) => next.has(node) && !crossed.has(node);
      const shouldAnimate =
        pass !== "still" &&
        positions !== null &&
        !reducedMotion?.matches &&
        fadeCount <= MAX_FADED_ROWS_PER_UPDATE;
      // A removal near the bottom shrinks the list and the browser clamps scrollTop, moving
      // every row on screen; offsets include that shift so those rows slide instead of jump.
      let shift = 0;
      if (scroller !== null) {
        const max = scroller.scrollHeight - scroller.clientHeight;
        if (scrollTop > max && scroller.scrollTop >= max - 1)
          shift = scroller.scrollTop - scrollTop;
      }
      const movedDelta = new Map<HTMLElement, number>();
      const nextOrder = [...next.keys()];
      const oldOrder = positions === null ? [] : [...positions.keys()];
      const ridingDelta = (
        order: readonly HTMLElement[],
        index: number,
        retained: (node: HTMLElement) => boolean,
      ) => {
        for (let cursor = index - 1; cursor >= 0; cursor--) {
          const node = order[cursor]!;
          const delta = movedDelta.get(node);
          if (delta !== undefined) return delta;
          if (retained(node)) return remainingOffset(node);
        }
        return undefined;
      };
      const timing = pass === "still" ? motionTimings.rows : motionTimings[pass];
      // Each run is cut from the bottom as it plays: the visible part hangs from the header the run
      // rides and grows by the run's height, so its edge meets the next retained row's own slide.
      const entryRuns =
        shouldAnimate && pass === "shelf"
          ? runExtents(nextOrder, next, (node) => positions!.has(node) && !crossed.has(node))
          : undefined;
      const exitRuns =
        shouldAnimate && pass === "shelf" ? runExtents(oldOrder, positions!, kept) : undefined;
      if (!shouldAnimate) clearFades();
      else {
        for (const [node, position] of next) {
          const previousTop = crossed.has(node) ? undefined : positions!.get(node)?.top;
          if (previousTop === undefined || previousTop + shift === position.top) continue;
          movedDelta.set(node, previousTop + remainingOffset(node) - position.top + shift);
        }
        for (const [node, position] of positions!) {
          if (kept(node)) continue;
          const delta = ridingDelta(oldOrder, oldOrder.indexOf(node), kept);
          fadeOut(
            node,
            position,
            delta === undefined ? rowTravel(position.height) : -delta,
            shift,
            timing,
            exitRuns?.get(node),
          );
        }
        // The clones above read these animations, so they stop only now.
        for (const node of crossed) {
          cancel(node);
          entering.get(node)?.animation.cancel();
          entering.delete(node);
        }
      }
      for (const [node, entry] of entering) {
        if (!next.has(node)) {
          entry.animation.cancel();
          entering.delete(node);
        }
      }
      for (const node of running.keys()) {
        if (!shouldAnimate || !next.has(node)) cancel(node);
      }
      if (shouldAnimate) {
        for (const [index, node] of nextOrder.entries()) {
          const position = next.get(node)!;
          const previousTop = positions!.get(node)?.top;
          if (previousTop === undefined || crossed.has(node)) {
            if (position.height > 0) {
              const delta = ridingDelta(
                nextOrder,
                index,
                (n) => positions!.has(n) && !crossed.has(n),
              );
              let travel = delta ?? -rowTravel(position.height);
              const run = entryRuns?.get(node);
              const bottom = position.top + position.height;
              const cut = run ? { from: bottom - run.top, to: bottom - run.bottom } : null;
              let opacity = 0;
              const key = run && rowKey(node);
              if (key) {
                for (const [clone, exit] of exiting) {
                  if (exit.key !== key) continue;
                  const t = progress(exit.animation);
                  travel = exit.top + exit.travel * t + shift - position.top;
                  opacity = exit.opacity * (1 - t);
                  if (cut && exit.cut) cut.from = exit.cut.from + (exit.cut.to - exit.cut.from) * t;
                  exit.animation.cancel();
                  clone.remove();
                  exiting.delete(clone);
                  break;
                }
              }
              move(node, travel, timing);
              const animation = node.animate(
                cutFrames({ opacity }, { opacity: 1 }, cut, position.height),
                timing,
              );
              entering.set(node, { animation, opacity, cut });
              animation.addEventListener(
                "finish",
                () => {
                  if (entering.get(node)?.animation === animation) entering.delete(node);
                },
                { once: true },
              );
            }
            continue;
          }
          const delta = movedDelta.get(node);
          // Computed progress includes easing; carry forward only our translation, never dnd-kit's
          // transforms.
          if (delta !== undefined) move(node, delta, timing);
        }
      }
      if (released !== null) {
        if (!reducedMotion?.matches) {
          for (const [node, position] of next) {
            const top = released.tops.get(node);
            if (top !== undefined) move(node, top - position.top, motionTimings.rows);
          }
        }
        released = null;
      }
      positions = next;
      if (scroller !== null) scrollTop = scroller.scrollTop;
    },
    release(labelHeight: number) {
      suspend();
      const offset = Math.min(labelHeight, scroller?.scrollTop ?? 0);
      const origin = parent.getBoundingClientRect().top + offset;
      released = {
        tops: new Map(
          Array.from(parent.children)
            .filter(
              (node): node is HTMLElement => node instanceof HTMLElement && !exiting.has(node),
            )
            .map((node) => [node, node.getBoundingClientRect().top - origin]),
        ),
        scrollTop: (scroller?.scrollTop ?? 0) - offset,
      };
    },
    suspend,
    dispose() {
      suspend();
      scroller?.removeEventListener("scroll", trackScroll);
      parent.style.paddingBottom = originalPaddingBottom;
      disposed = true;
    },
  };
}
