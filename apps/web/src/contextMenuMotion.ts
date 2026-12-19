import { followGlass } from "./components/liquid-glass/glass-layer";

/** A damped spring from 0 to 1 as a CSS `linear()` easing, sampled until it has settled. */
function springEasing(period: number, bounce: number) {
  const omega = (2 * Math.PI) / period;
  const zeta = 1 - bounce;
  const damped = omega * Math.sqrt(1 - zeta * zeta);
  const at = (t: number) =>
    1 -
    Math.exp(-zeta * omega * t) *
      (Math.cos(damped * t) + ((zeta * omega) / damped) * Math.sin(damped * t));
  const seconds = Math.log(500) / (zeta * omega);
  const steps = 48;
  const points = Array.from({ length: steps + 1 }, (_, i) =>
    i === steps ? "1" : at((seconds * i) / steps).toFixed(4),
  );
  return { easing: `linear(${points.join(",")})`, duration: seconds * 1000 };
}

const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
// `linear()` is newer than the browsers the app targets, and WAAPI throws on an easing it can't parse.
const GROW =
  typeof CSS !== "undefined" && CSS.supports?.("transition-timing-function", "linear(0, 1)")
    ? springEasing(0.4, 0.25)
    : { easing: EASE_OUT, duration: 300 };

const openAnimations = new WeakMap<HTMLElement, Animation[]>();
const closing = new WeakMap<HTMLElement, Animation[]>();

function moves(menu: HTMLElement): boolean {
  return (
    typeof menu.animate === "function" &&
    !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

/** Keeps a new menu invisible until `growMenu` has placed it and knows where it grows from. */
export function hideMenuUntilGrown(menu: HTMLElement): void {
  if (moves(menu)) menu.style.opacity = "0";
}

const HIDDEN = { opacity: "0", rows: { opacity: "0", filter: "blur(4px)" } };

function currentScale(menu: HTMLElement): number {
  return Number(/^matrix\(([^,]+)/.exec(getComputedStyle(menu).transform)?.[1] ?? 1);
}

function glassHostsOf(root: Element): Element[] {
  const hosts = [...root.querySelectorAll("[data-glass-host]")];
  return root.matches("[data-glass-host]") ? [root, ...hosts] : hosts;
}

/**
 * The menu grows out of `origin` (px from its own top left: the pointer, or a submenu's trigger;
 * null keeps its CSS transform-origin) on a spring that lands a little past full size, and its
 * rows come into focus as it does.
 */
export function growMenu(
  menu: HTMLElement,
  content: HTMLElement,
  origin: { x: number; y: number } | null,
  fromScale: number,
  from: { opacity: string; rows: Keyframe } = HIDDEN,
): void {
  if (closing.has(menu)) return;
  menu.style.opacity = "";
  if (!moves(menu)) return;
  if (origin) menu.style.transformOrigin = `${origin.x}px ${origin.y}px`;
  // Liquid glass reads the page it covers on screen while this is set, not its unscaled box.
  menu.dataset.glassScaled = "";
  const grow = menu.animate([{ transform: `scale(${fromScale})` }, { transform: "none" }], GROW);
  followGlass(menu);
  grow.addEventListener("finish", () => {
    delete menu.dataset.glassScaled;
    // The spring's last fractional scale can round to the same capture key as full size.
    for (const host of glassHostsOf(menu)) host.dispatchEvent(new Event("glass-repaint"));
  });
  openAnimations.set(menu, [
    grow,
    menu.animate([{ opacity: from.opacity }, { opacity: 1 }], { duration: 90, easing: "linear" }),
    content.animate([from.rows, { opacity: 1, filter: "blur(0px)" }], {
      duration: 220,
      delay: 30,
      easing: EASE_OUT,
      fill: "backwards",
    }),
  ]);
}

/**
 * The rows fade first, then the menu shrinks back to where it grew from, slowing as it lands, and
 * `remove` runs once it is gone. A menu that is leaving no longer takes the pointer or focus.
 */
export function shrinkMenu(menu: HTMLElement, content: HTMLElement | null, remove: () => void) {
  if (closing.has(menu)) return;
  closing.set(menu, []);
  if (!moves(menu) || menu.style.opacity === "0") {
    remove();
    return;
  }
  menu.inert = true;
  menu.dataset.glassScaled = "";
  menu.setAttribute("aria-hidden", "true");
  menu.style.pointerEvents = "none";
  // Shut half way through growing, it shrinks from the size it had reached, its rows as they were.
  const { transform, opacity } = getComputedStyle(menu);
  const rows = content ? getComputedStyle(content) : null;
  const rowsFrom = { opacity: rows?.opacity ?? "1", filter: rows?.filter ?? "none" };
  for (const animation of openAnimations.get(menu) ?? []) animation.cancel();
  openAnimations.delete(menu);
  const shrink = menu.animate(
    [
      { transform, opacity },
      { opacity, offset: 0.3 },
      { transform: "scale(0.3)", opacity: 0 },
    ],
    { duration: 220, easing: EASE_OUT, fill: "forwards" },
  );
  followGlass(menu);
  const fade = content?.animate([rowsFrom, { opacity: 0, filter: rowsFrom.filter }], {
    duration: 100,
    easing: "ease-out",
    fill: "forwards",
  });
  closing.set(menu, fade ? [shrink, fade] : [shrink]);
  shrink.finished.then(remove, remove);
}

/**
 * Opened again while it shrinks (a menu that stays mounted, as a React one does), the menu takes
 * the pointer and focus back and grows from the size and fade it had shrunk to.
 */
export function regrowMenu(menu: HTMLElement, content: HTMLElement, fromScale: number): void {
  const leaving = closing.get(menu);
  let from = HIDDEN;
  if (leaving) {
    if (leaving.length > 0) {
      fromScale = currentScale(menu);
      const rows = getComputedStyle(content);
      from = {
        opacity: getComputedStyle(menu).opacity,
        rows: { opacity: rows.opacity, filter: rows.filter },
      };
    }
    for (const animation of leaving) animation.cancel();
    closing.delete(menu);
    delete menu.dataset.glassScaled;
    menu.inert = false;
    menu.removeAttribute("aria-hidden");
    menu.style.pointerEvents = "";
  }
  growMenu(menu, content, null, fromScale, from);
}

/** Where `rect`, measured inside `menu`, lies once the menu has finished growing. */
export function settledRect(menu: HTMLElement | undefined, rect: DOMRect): DOMRect {
  if (!menu || !openAnimations.has(menu) || typeof getComputedStyle !== "function") return rect;
  const scale = currentScale(menu);
  if (!(scale > 0) || scale === 1) return rect;
  const [originX = 0, originY = 0] = menu.style.transformOrigin.split(" ").map(Number.parseFloat);
  const x = Number.parseFloat(menu.style.left) + originX;
  const y = Number.parseFloat(menu.style.top) + originY;
  return new DOMRect(
    x + (rect.left - x) / scale,
    y + (rect.top - y) / scale,
    rect.width / scale,
    rect.height / scale,
  );
}
