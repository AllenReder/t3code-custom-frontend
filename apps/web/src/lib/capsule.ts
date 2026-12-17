import { observeResize } from "./observeResize";

/**
 * A ref that marks its element `data-capsule` while its corners reach half its height, as liquid
 * glass marks `data-glass-pill`, so CSS draws its ends as semicircles whatever curve it asks for.
 */
export function capsuleRef(element: HTMLElement | null) {
  if (!element) return;
  return observeResize(element, () => {
    const radius = parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
    const shortSide = Math.min(element.offsetWidth, element.offsetHeight);
    element.toggleAttribute("data-capsule", radius >= shortSide / 2 - 0.5);
  });
}
