import type { CSSProperties } from "react";

/**
 * Popover-tier motion for the details card and its chat lane. The layout-panel
 * duration setting stays separate so popovers keep their own cadence.
 */
export const PANEL_SLIDE_OPEN_MS = 260;
export const PANEL_SLIDE_CLOSE_MS = 160;

export const panelSlideMotionStyle = {
  "--panel-slide-open-duration": `${PANEL_SLIDE_OPEN_MS}ms`,
  "--panel-slide-close-duration": `${PANEL_SLIDE_CLOSE_MS}ms`,
  "--panel-slide-open-ease": "cubic-bezier(0.4, 0, 0.2, 1)",
  "--panel-slide-close-ease": "cubic-bezier(0.4, 0, 1, 1)",
} as CSSProperties;
