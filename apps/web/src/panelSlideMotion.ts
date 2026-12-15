import type { CSSProperties } from "react";

/**
 * Popover-tier motion for the details card and its chat lane. The layout-panel
 * duration setting stays separate so popovers keep their own cadence.
 * The fade runs shorter than the move so the card is visible while it still travels.
 */
const EXPAND = "cubic-bezier(0.16, 1, 0.3, 1)";
const ACCELERATE = "cubic-bezier(0.4, 0, 1, 1)";
const STANDARD = "cubic-bezier(0.4, 0, 0.2, 1)";
const EASE_OUT = "cubic-bezier(0, 0, 0.2, 1)";

const PANEL_MOVE_OPEN_MS = 280;
export const PANEL_SLIDE_CLOSE_MS = 160;
export const CHAT_LANE_OPEN_MS = PANEL_MOVE_OPEN_MS;
export const CHAT_LANE_CLOSE_MS = 200;

const open = {
  move: `${PANEL_MOVE_OPEN_MS}ms`,
  moveEase: EXPAND,
  fade: "140ms",
  fadeEase: EASE_OUT,
};
const close = {
  move: `${PANEL_SLIDE_CLOSE_MS}ms`,
  moveEase: ACCELERATE,
  fade: "110ms",
  fadeEase: "linear",
};

export const panelSlideMotionStyle = {
  // Pairs with the inline card's `transition-[translate,opacity]`; CSS repeats the list for `top`.
  "--panel-slide-open-duration": `${open.move}, ${open.fade}`,
  "--panel-slide-open-ease": `${open.moveEase}, ${open.fadeEase}`,
  "--panel-slide-close-duration": `${close.move}, ${close.fade}`,
  "--panel-slide-close-ease": `${close.moveEase}, ${close.fadeEase}`,
  // Pairs with the popover's `transition-[translate,scale,width,height,opacity]`.
  "--panel-reveal-open-duration": `${open.move}, ${open.move}, ${open.move}, ${open.move}, ${open.fade}`,
  "--panel-reveal-open-ease": `${open.moveEase}, ${open.moveEase}, ${open.moveEase}, ${open.moveEase}, ${open.fadeEase}`,
  "--panel-reveal-close-duration": `${close.move}, ${close.move}, ${close.move}, ${close.move}, ${close.fade}`,
  "--panel-reveal-close-ease": `${close.moveEase}, ${close.moveEase}, ${close.moveEase}, ${close.moveEase}, ${close.fadeEase}`,
  // The chat lane stays on screen, so it settles instead of accelerating out like the card.
  "--chat-lane-open-duration": `${CHAT_LANE_OPEN_MS}ms`,
  "--chat-lane-open-ease": EXPAND,
  "--chat-lane-close-duration": `${CHAT_LANE_CLOSE_MS}ms`,
  "--chat-lane-close-ease": STANDARD,
} as CSSProperties;
