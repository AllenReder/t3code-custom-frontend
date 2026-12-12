/**
 * The sizes of the glass feedback surfaces, in one place (S7): kit shapes (22px toast corners, pill
 * fields and badges) at the components' own heights. The glass's rim, bend and light are drawn per
 * design unit of height, so a corner that is rounder reads stronger.
 */
export const glassFeedbackSize = {
  toast: {
    /** The viewport's width cap. */
    width: "max-w-90",
    radius: "rounded-[22px]",
    /** The content's padding: before the text, and above and below it (a stacked layout is tighter). The end padding is the toast's, for its buttons. */
    padding: { start: "pl-4", inline: "py-3", stacked: "py-2.5" },
    text: "text-sm",
  },
  tooltip: { radius: "rounded-xl", padding: "px-2.5 py-1", text: "text-xs" },
  input: {
    /** The text box's height and line height, per `size` of `Input` and `NumberField`. */
    height: {
      default: "h-8.5 leading-8.5 sm:h-7.5 sm:leading-7.5",
      compact: "h-7 leading-7 sm:h-7 sm:leading-7",
      sm: "h-7.5 leading-7.5 sm:h-6.5 sm:leading-6.5",
      lg: "h-9.5 leading-9.5 sm:h-8.5 sm:leading-8.5",
    },
    /** The corners of an `Input` (`compact` is the sidebar's and the toolbars') and of an `InputGroup`. */
    radius: {
      default: "rounded-full",
      compact: "rounded-full",
      // A group that holds a textarea or a row of its own stays a box.
      group:
        "rounded-full has-[textarea]:rounded-2xl has-data-[align=block-end]:rounded-2xl has-data-[align=block-start]:rounded-2xl",
    },
  },
  /** A badge's box: height, width, padding, radius and text. */
  badge: {
    control:
      "h-7 min-w-7 rounded-full px-[calc(--spacing(2)-1px)] text-sm sm:h-6 sm:min-w-6 sm:text-xs",
    default:
      "h-5.5 min-w-5.5 rounded-full px-[calc(--spacing(1)-1px)] text-sm sm:h-4.5 sm:min-w-4.5 sm:text-xs",
    lg: "h-6.5 min-w-6.5 rounded-full px-[calc(--spacing(1.5)-1px)] text-base sm:h-5.5 sm:min-w-5.5 sm:text-sm",
    // Fractional leading rounds font metrics and raises fixed-height labels, especially under zoom.
    sm: "h-5 min-w-5 rounded-full px-[calc(--spacing(1)-1px)] text-xs leading-none sm:h-4 sm:min-w-4 sm:text-[.625rem]",
  },
  /** A key cap's box. */
  kbd: "h-5 min-w-5 rounded-md px-1 text-xs",
} as const;
