/**
 * The sizes of popup panels and their rows, in one place (S2): kit shapes at the toolbar's 32px row
 * height. Menus, selects, comboboxes, autocompletes and the context menu take their classes from
 * here. The kit reads the panel's corner radius from the popup element, so `panel` must sit on that
 * element.
 */
export const glassPopupSize = {
  panel: "rounded-2xl",
  /** Padding between the panel's edge and its rows. */
  pad: "p-1",
  /** A row's minimum height and font size. */
  row: "min-h-8 text-sm",
  /** A row's corner radius, concentric with the panel's minus its padding. */
  rowShape: "rounded-xl",
  rowX: "px-3",
} as const;
