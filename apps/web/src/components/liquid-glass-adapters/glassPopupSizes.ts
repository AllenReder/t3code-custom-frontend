/**
 * The sizes of popup panels and their rows, in one place (S2). Menus, selects, comboboxes,
 * autocompletes and the context menu take their classes from `glassPopupSize`. The kit reads the
 * panel's corner radius from the popup element, so `panel` must sit on that element.
 */
interface GlassPopupSizes {
  /** The panel's corner radius. */
  readonly panel: string;
  /** Padding between the panel's edge and its rows. */
  readonly pad: string;
  /** A row's minimum height and font size. */
  readonly row: string;
  /** A row's corner radius, concentric with the panel's minus its padding. */
  readonly rowShape: string;
  /** A row's horizontal padding. */
  readonly rowX: string;
}

// What the popups were before the glass: 32px rows on touch widths, 28px from the sm breakpoint.
const today: GlassPopupSizes = {
  panel: "rounded-lg",
  pad: "p-1",
  row: "min-h-8 text-base sm:min-h-7 sm:text-sm",
  rowShape: "rounded-sm",
  rowX: "px-2",
};

// A kit-like set that keeps today's row height: 32px rows, 16px panel, 4px padding, 14px text.
const compact: GlassPopupSizes = {
  panel: "rounded-2xl",
  pad: "p-1",
  row: "min-h-8 text-sm",
  rowShape: "rounded-xl",
  rowX: "px-3",
};

// The kit's menu: 40px rows, 24px panel, 6px padding, 15px text.
const kit: GlassPopupSizes = {
  panel: "rounded-[24px]",
  pad: "p-1.5",
  row: "min-h-10 text-[15px]",
  rowShape: "rounded-2xl",
  rowX: "px-3.5",
};

const presets = { today, compact, kit };

export const glassPopupSize: GlassPopupSizes = presets.today;
