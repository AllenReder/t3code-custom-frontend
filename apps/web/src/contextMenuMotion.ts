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

const GROW = springEasing(0.4, 0.25);
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

const openAnimations = new WeakMap<HTMLElement, Animation[]>();
const closing = new WeakSet<HTMLElement>();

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

/**
 * The menu grows out of `origin` (px from its own top left: the pointer, or a submenu's trigger)
 * on a spring that lands a little past full size, and its rows come into focus as it does.
 */
export function growMenu(
  menu: HTMLElement,
  content: HTMLElement,
  origin: { x: number; y: number },
  fromScale: number,
): void {
  if (closing.has(menu) || !moves(menu)) return;
  menu.style.transformOrigin = `${origin.x}px ${origin.y}px`;
  menu.style.opacity = "";
  // Liquid glass reads the page it covers on screen while this is set, not its unscaled box.
  menu.dataset.glassScaled = "";
  const grow = menu.animate([{ transform: `scale(${fromScale})` }, { transform: "none" }], GROW);
  grow.addEventListener("finish", () => delete menu.dataset.glassScaled);
  openAnimations.set(menu, [
    grow,
    menu.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 90, easing: "linear" }),
    content.animate(
      [
        { opacity: 0, filter: "blur(4px)" },
        { opacity: 1, filter: "blur(0px)" },
      ],
      { duration: 220, delay: 30, easing: EASE_OUT, fill: "backwards" },
    ),
  ]);
}

/**
 * The rows fade first, then the menu shrinks back to where it grew from, slowing as it lands, and
 * `remove` runs once it is gone. A menu that is leaving no longer takes the pointer or focus.
 */
export function shrinkMenu(menu: HTMLElement, content: HTMLElement | null, remove: () => void) {
  if (closing.has(menu)) return;
  closing.add(menu);
  if (!moves(menu) || menu.style.opacity === "0") {
    remove();
    return;
  }
  menu.inert = true;
  menu.dataset.glassScaled = "";
  menu.setAttribute("aria-hidden", "true");
  menu.style.pointerEvents = "none";
  // Shut half way through growing, it shrinks from the size it had reached.
  const { transform, opacity } = getComputedStyle(menu);
  for (const animation of openAnimations.get(menu) ?? []) animation.cancel();
  openAnimations.delete(menu);
  content?.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 100,
    easing: "ease-out",
    fill: "forwards",
  });
  menu
    .animate(
      [
        { transform, opacity },
        { opacity, offset: 0.3 },
        { transform: "scale(0.3)", opacity: 0 },
      ],
      { duration: 220, easing: EASE_OUT, fill: "forwards" },
    )
    .finished.then(remove, remove);
}
