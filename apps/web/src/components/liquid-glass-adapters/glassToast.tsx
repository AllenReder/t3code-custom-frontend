import type { PointerEvent, TransitionEvent } from "react";

import { GlassLayer, followGlass } from "../liquid-glass/glass-layer";
import { popupGlassProps } from "./glassPopupLook";

/**
 * A toast moves by CSS (the stack's transitions, a swipe), so its glass reads the page again from a
 * picture this many px wider than itself instead of taking one on every frame it moves. A toast
 * keeps its width, so no columns are spared beside it.
 */
const TOAST_SLACK = { x: 96, y: 240, fixedWidth: true };

/** Spread on a toast's root, which is the glass's host. */
export const TOAST_GLASS_HOST = { "data-glass-host": "" } as const;

/**
 * The toast's glass and the soft shadow under it, as the root's first children. The kit clears the
 * host's own box-shadow once its glass draws, and an outer shadow never paints inside its own box.
 */
export function ToastGlass({ moves = true }: { readonly moves?: boolean }) {
  return (
    <>
      <GlassLayer
        material="clear"
        swell={false}
        {...(moves ? { slack: TOAST_SLACK } : undefined)}
        {...popupGlassProps()}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[inherit]"
        style={{ zIndex: -2, boxShadow: "0 10px 30px rgb(0 0 0 / 0.1)" }}
      />
    </>
  );
}

/**
 * On the viewport: whatever moves a toast (a transition of the stack, a swipe under the pointer)
 * has its glass follow, which measures every glass under the viewport while it does.
 */
export const toastGlassFollow = {
  onTransitionRun: (event: TransitionEvent<HTMLElement>) => followGlass(event.currentTarget),
  onPointerDown: (event: PointerEvent<HTMLElement>) => followGlass(event.currentTarget),
  onPointerMove: (event: PointerEvent<HTMLElement>) => {
    if (event.buttons) followGlass(event.currentTarget);
  },
};
