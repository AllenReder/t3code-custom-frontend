interface TurnSpan {
  top: number;
  bottom: number;
  open: boolean;
  closed: boolean;
  /** A row this turn showed last time too, with how far it has moved since. */
  shift: number | null;
}

interface TurnBox {
  readonly element: HTMLDivElement;
  top: number;
  closed: boolean;
}

/**
 * Draws one chat backdrop card per agent turn, in the list's row container so it scrolls with
 * the rows and paints under them. A blur per row would only see the wallpaper behind that
 * row, so rows would meet at hard seams. Height eases as a turn grows.
 */
export function startTurnBackdrops(canvas: HTMLElement): () => void {
  const layer = document.createElement("div");
  layer.dataset.turnBackdrops = "";
  layer.setAttribute("aria-hidden", "true");
  const boxes = new Map<string, TurnBox>();
  let rowTops = new Map<string, number>();
  let container: HTMLElement | null = null;
  // The last latest turn drawn (a moment ending on a user message keeps it), and one that began
  // since and has no card yet.
  let latest: string | null = null;
  let pending: string | null = null;
  // The last draw found no conversation, as in a new thread before its first rows mount.
  let empty = false;
  let instant: HTMLElement[] = [];
  let frame = 0;

  const schedule = () => {
    frame ||= requestAnimationFrame(draw);
  };

  function draw() {
    frame = 0;
    for (const element of instant) delete element.dataset.instant;
    instant = [];

    // A row, not the list's header (a side chat's "Context from" line), which sits outside it.
    const found =
      canvas
        .querySelector<HTMLElement>(
          ".messages-timeline-scroll .messages-timeline-row-frame [data-timeline-row-id]",
        )
        ?.closest<HTMLElement>(".legend-list-content-container > div") ?? null;
    const replaced = found !== container;
    if (replaced) {
      container = found;
      for (const box of boxes.values()) box.element.remove();
      boxes.clear();
      rowTops = new Map();
    }
    if (container === null) {
      empty = true;
      layer.remove();
      return;
    }
    const fromEmpty = empty;
    empty = false;
    // Moving the layer would cancel its cards' transitions; z-index paints it under the rows.
    if (layer.parentElement !== container) container.append(layer);

    // Reads, all before any write.
    const origin = container.getBoundingClientRect().top;
    const rows = [...container.querySelectorAll<HTMLElement>("[data-turn]")]
      .map((row) => {
        const rect = (row.querySelector(".chat-content-lane") ?? row).getBoundingClientRect();
        const edge = row.dataset.turnEdge;
        // An inline footer shares its message's list row but sits below the card.
        const body =
          edge === "end" || edge === "both" ? row.querySelector("[data-turn-body]") : null;
        return {
          id: row.querySelector<HTMLElement>("[data-timeline-row-id]")?.dataset.timelineRowId,
          turn: row.dataset.turn ?? "",
          edge,
          top: rect.top - origin,
          bottom: (body?.getBoundingClientRect().bottom ?? rect.bottom) - origin,
        };
      })
      .toSorted((a, b) => a.top - b.top);
    const spans = new Map<string, TurnSpan>();
    const tops = new Map<string, number>();
    for (const { id, turn, edge, top, bottom } of rows) {
      const before = id === undefined ? undefined : rowTops.get(id);
      if (id !== undefined) tops.set(id, top);
      const span = spans.get(turn);
      const closed = edge === "end" || edge === "both";
      if (span) {
        span.bottom = Math.max(span.bottom, bottom);
        span.closed = closed;
        span.shift ??= before === undefined ? null : top - before;
      } else {
        const open = edge === "start" || edge === "both";
        spans.set(turn, {
          top,
          bottom,
          open,
          closed,
          shift: before === undefined ? null : top - before,
        });
      }
    }
    rowTops = tops;
    // Every row names the thread's latest turn, so it is known while that turn's rows aren't mounted.
    const current =
      container.querySelector<HTMLElement>("[data-latest-turn]")?.dataset.latestTurn ?? null;
    const running = container.querySelector('[data-timeline-row-kind="working"]') !== null;
    const shown = new Map(
      [...boxes].map(([turn, box]) => [turn, box.element.getBoundingClientRect().height]),
    );

    // Writes.
    for (const [turn, box] of boxes) {
      if (spans.has(turn)) continue;
      box.element.remove();
      boxes.delete(turn);
    }
    // A new list, another thread in the same list, or a jump far away: nothing here just began.
    // A conversation that was empty a moment ago did begin, if its turn is still running.
    const opening = (replaced && !fromEmpty) || (shown.size > 0 && boxes.size === 0);
    if (opening) pending = null;
    if (current !== null) {
      if (!opening && current !== latest && (running || !fromEmpty)) pending = current;
      latest = current;
    }
    for (const [turn, span] of spans) {
      const height = span.bottom - span.top;
      const box = boxes.get(turn) ?? {
        element: document.createElement("div"),
        top: span.top,
        closed: span.closed,
      };
      const visible = shown.get(turn);
      // Where the bottom edge starts. A new card is already whole, unless its turn just began at
      // the end: that grows in from nothing. An edge where the list stopped rendering jumps to the
      // rows. Otherwise a card whose top moved carries its edge with its rows, and any other
      // change, like work rows folding as a turn ends, eases from where the edge is.
      let from = height;
      if (visible === undefined) {
        boxes.set(turn, box);
        layer.append(box.element);
        if (turn === pending) {
          if (span.open) from = 0;
          pending = null;
        }
      } else if (box.closed) {
        const moved = span.top - box.top;
        from = Math.abs(moved) > 0.5 ? visible - moved + (span.shift ?? moved) : visible;
      }
      const { element } = box;
      const jumps = Math.abs(from - (visible ?? height)) > 0.5;
      if (jumps) {
        element.dataset.instant = "";
        instant.push(element);
      }
      box.top = span.top;
      box.closed = span.closed;
      element.style.top = `${span.top}px`;
      element.style.height = `${jumps ? from : height}px`;
      element.toggleAttribute("data-open", span.open);
      element.toggleAttribute("data-closed", span.closed);
    }
    if (instant.length > 0) schedule();
  }

  // Rows mount, unmount and move by restyling the container's children; a row whose height
  // changes moves the rows after it, or the container's own height for the last one.
  const relevant = (record: MutationRecord) => {
    if (layer.contains(record.target)) return false;
    if (container === null || !container.isConnected) return record.type === "childList";
    return (
      record.target === container ||
      record.target.parentElement === container ||
      (record.type === "attributes" && record.attributeName !== "style")
    );
  };
  const mutations = new MutationObserver((records) => {
    if (records.some(relevant)) schedule();
  });
  mutations.observe(canvas, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["style", "data-turn", "data-turn-edge", "data-latest-turn"],
  });
  canvas.dataset.turnCards = "";
  schedule();

  return () => {
    mutations.disconnect();
    cancelAnimationFrame(frame);
    layer.remove();
    delete canvas.dataset.turnCards;
  };
}
