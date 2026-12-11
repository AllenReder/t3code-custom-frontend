import { isElementOfAnyWindow } from "../../lib/ownerWindow";

const HOLD_ANIMATION = "lg-hold";

/**
 * Base UI unmounts a popup once the popup's own animations finish, but the kit closes its glass on
 * a child `[data-glass-hold]`. index.css gives a closing `[data-glass-popup]` a stand-in `lg-hold`
 * animation; this finishes it when the child's animation ends or is cancelled.
 */
function finishPopupHold(event: AnimationEvent): void {
  const { target } = event;
  if (!isElementOfAnyWindow(target) || !target.matches("[data-glass-hold]")) return;
  for (const animation of target.closest("[data-glass-popup]")?.getAnimations() ?? []) {
    // `instanceof CSSAnimation` would fail for a popup drawn into a pop-out window.
    if ("animationName" in animation && animation.animationName === HOLD_ANIMATION) {
      animation.finish();
    }
  }
}

const installed = new WeakMap<Document, () => void>();

/** Listens once for the whole document, so no popup wires a ref. Returns the uninstall. */
export function installGlassPopupHold(doc: Document): () => void {
  const existing = installed.get(doc);
  if (existing) return existing;
  doc.addEventListener("animationend", finishPopupHold, true);
  doc.addEventListener("animationcancel", finishPopupHold, true);
  const uninstall = () => {
    doc.removeEventListener("animationend", finishPopupHold, true);
    doc.removeEventListener("animationcancel", finishPopupHold, true);
    installed.delete(doc);
  };
  installed.set(doc, uninstall);
  return uninstall;
}
