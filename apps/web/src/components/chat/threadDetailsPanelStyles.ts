const THREAD_DETAILS_PANEL_RESTING_BUTTON_SURFACE_CLASS = "bg-transparent shadow-none";

const THREAD_DETAILS_PANEL_HOVER_SURFACE_CLASS =
  "hover:!bg-black/[0.035] data-pressed:!bg-black/[0.035] dark:hover:!bg-white/[0.08] dark:data-pressed:!bg-white/[0.08]";

// Each half of a two-part row is a capsule of its own: both show while the row is in use, and the
// half under the pointer (or whose popup is open) doubles its fill. `!` lets that beat the group fill.
const THREAD_DETAILS_PANEL_HALF_ACTIVE_SURFACE_CLASS =
  "hover:!bg-black/[0.07] data-pressed:!bg-black/[0.07] dark:hover:!bg-white/[0.15] dark:data-pressed:!bg-white/[0.15]";

const THREAD_DETAILS_PANEL_ROW_SURFACE_CLASS = `${THREAD_DETAILS_PANEL_RESTING_BUTTON_SURFACE_CLASS} ${THREAD_DETAILS_PANEL_HOVER_SURFACE_CLASS}`;
const THREAD_DETAILS_PANEL_SPLIT_BUTTON_SURFACE_CLASS = `${THREAD_DETAILS_PANEL_RESTING_BUTTON_SURFACE_CLASS} group-hover/details-split:bg-black/[0.035] group-has-[[data-popup-open]]/details-split:bg-black/[0.035] dark:group-hover/details-split:bg-white/[0.08] dark:group-has-[[data-popup-open]]/details-split:bg-white/[0.08] ${THREAD_DETAILS_PANEL_HALF_ACTIVE_SURFACE_CLASS} data-popup-open:!bg-black/[0.07] dark:data-popup-open:!bg-white/[0.15]`;
const THREAD_DETAILS_PANEL_SELECT_HALF_SURFACE_CLASS = `group-hover/details-select:bg-black/[0.035] group-data-popup-open/details-select:bg-black/[0.035] dark:group-hover/details-select:bg-white/[0.08] dark:group-data-popup-open/details-select:bg-white/[0.08] ${THREAD_DETAILS_PANEL_HALF_ACTIVE_SURFACE_CLASS}`;

export const THREAD_DETAILS_PANEL_ROW_CONTENT_CLASS = "gap-2.5 px-2.5 text-left";

export const THREAD_DETAILS_PANEL_LABEL_CLASS =
  "[text-box:trim-both_cap_alphabetic] overflow-x-clip overflow-y-visible";

const THREAD_DETAILS_PANEL_CONTROL_CLASS = `h-8 min-w-0 rounded-full border-transparent ${THREAD_DETAILS_PANEL_ROW_CONTENT_CLASS} text-[13px] font-medium text-foreground/80`;

export const THREAD_DETAILS_PANEL_INLINE_CLASS = `${THREAD_DETAILS_PANEL_CONTROL_CLASS} border-0 px-2 ${THREAD_DETAILS_PANEL_RESTING_BUTTON_SURFACE_CLASS}`;

export const THREAD_DETAILS_PANEL_ROW_CLASS = `${THREAD_DETAILS_PANEL_CONTROL_CLASS} w-full justify-start ${THREAD_DETAILS_PANEL_ROW_SURFACE_CLASS}`;

export const THREAD_DETAILS_PANEL_SELECT_ROW_CLASS = `${THREAD_DETAILS_PANEL_CONTROL_CLASS} group/details-select w-full justify-start ${THREAD_DETAILS_PANEL_RESTING_BUTTON_SURFACE_CLASS} gap-0.5 px-0 [&_[data-slot=select-icon]]:flex [&_[data-slot=select-icon]]:h-full [&_[data-slot=select-icon]]:w-8 [&_[data-slot=select-icon]]:shrink-0 [&_[data-slot=select-icon]]:items-center [&_[data-slot=select-icon]]:justify-center [&_[data-slot=select-icon]>svg]:me-0 [&_[data-slot=select-icon]>svg]:size-4 [&_[data-slot=select-icon]>svg]:text-muted-foreground [&_[data-slot=select-icon]>svg]:opacity-100`;

export const THREAD_DETAILS_PANEL_SELECT_LABEL_CLASS = `flex h-full min-w-0 flex-1 items-center rounded-full ${THREAD_DETAILS_PANEL_ROW_CONTENT_CLASS} ${THREAD_DETAILS_PANEL_SELECT_HALF_SURFACE_CLASS}`;

export const THREAD_DETAILS_PANEL_SELECT_ICON_CLASS = `rounded-full ${THREAD_DETAILS_PANEL_SELECT_HALF_SURFACE_CLASS}`;

export const THREAD_DETAILS_PANEL_LOCKED_ROW_CLASS = `h-8 w-full min-w-0 justify-start rounded-full border border-transparent ${THREAD_DETAILS_PANEL_ROW_CONTENT_CLASS} text-[13px] font-medium text-foreground/80 sm:h-8 sm:text-[13px]`;

export const THREAD_DETAILS_PANEL_ICON_CLASS = "size-4 shrink-0 text-muted-foreground";

export const THREAD_DETAILS_PANEL_CHEVRON_CLASS = "size-4 shrink-0 text-muted-foreground";

export const THREAD_DETAILS_PANEL_ICON_ACTION_CLASS = `size-6 justify-center rounded-full border-transparent bg-transparent p-0 sm:size-6 ${THREAD_DETAILS_PANEL_ROW_SURFACE_CLASS}`;

export const THREAD_DETAILS_PANEL_META_ACTION_CLASS = `h-6 gap-1 rounded-full border-transparent px-1.5 text-xs font-medium text-muted-foreground ${THREAD_DETAILS_PANEL_ROW_SURFACE_CLASS}`;

// Rounded for the fill a group can paint itself, such as Git progress behind its primary half.
export const THREAD_DETAILS_PANEL_SPLIT_GROUP_CLASS =
  "group/details-split flex w-full items-center rounded-full";

export const THREAD_DETAILS_PANEL_SPLIT_PRIMARY_CLASS = `${THREAD_DETAILS_PANEL_CONTROL_CLASS} flex-1 justify-start ${THREAD_DETAILS_PANEL_SPLIT_BUTTON_SURFACE_CLASS}`;

export const THREAD_DETAILS_PANEL_SPLIT_SECONDARY_CLASS = `${THREAD_DETAILS_PANEL_CONTROL_CLASS} h-auto min-h-8 w-8 self-stretch justify-center px-0 ${THREAD_DETAILS_PANEL_SPLIT_BUTTON_SURFACE_CLASS}`;

// The gap between the two capsules of a split row.
export const THREAD_DETAILS_PANEL_SPLIT_SEPARATOR_CLASS = "w-0.5 shrink-0";

export const BACKGROUND_WORK_TOOLTIP = {
  side: "top",
  align: "center",
  sideOffset: 4,
  collisionAvoidance: { align: "shift", fallbackAxisSide: "none" },
} as const;
