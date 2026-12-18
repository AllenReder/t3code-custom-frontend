import { useEffect, useState, type RefObject } from "react";

/** How long after the last scroll the glass stops repainting every frame. */
export const GLASS_SCROLL_SETTLE_MS = 150;
/** A list this close to its end shows only the room it keeps clear for the composer. */
const LIST_END_SLACK = 4;
/** What may scroll behind the composer: its own conversation, not a page or popup laid over it. */
const BEHIND_SCOPE = "[data-chat-canvas]";

/**
 * The composer's glass is resident, so it is read once and kept; while a list scrolls behind
 * `ref`, away from its end, it should repaint every frame (`live`) so what passes under it keeps
 * up, and settle again once the scroll stops.
 */
export function useLiveWhileScrolledBehind(ref: RefObject<HTMLElement | null>) {
  const [live, setLive] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to scroll events behind the element to drive its glass
  useEffect(() => {
    const host = ref.current;
    const scope = host?.closest(BEHIND_SCOPE);
    if (!host || !scope) return;
    let timer = 0;
    const away = new WeakSet<Element>();
    const onScroll = (event: Event) => {
      const box = event.target;
      if (!(box instanceof Element) || !scope.contains(box) || box.contains(host)) return;
      if (host.contains(box) || host.closest("[inert]")) return;
      const a = box.getBoundingClientRect();
      const b = host.getBoundingClientRect();
      if (!(a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom)) return;
      // The scroll that lands on the end still repaints: static glass re-reads at most every 120 ms
      // and would keep what was behind it a moment ago. Scrolls that stay at the end do not.
      const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight <= LIST_END_SLACK;
      if (atEnd && !away.has(box)) return;
      if (atEnd) away.delete(box);
      else away.add(box);
      setLive(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setLive(false), GLASS_SCROLL_SETTLE_MS);
    };
    addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      removeEventListener("scroll", onScroll, { capture: true });
      window.clearTimeout(timer);
    };
  }, [ref]);
  return live;
}
