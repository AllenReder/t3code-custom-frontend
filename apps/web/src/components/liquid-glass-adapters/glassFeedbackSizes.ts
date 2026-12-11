/**
 * The sizes of the glass feedback surfaces, in one place (S7): toasts, tooltips, fields, badges and
 * key caps. Each entry is a Tailwind class string, so the choice is one line. `glassFeedbackSize` is
 * the choice in force.
 */
interface GlassFeedbackSizes {
  readonly toast: {
    /** The viewport's width cap. */
    readonly width: string;
    readonly radius: string;
    /** The content's padding: before the text, and above and below it (a stacked layout is tighter). The end padding is the toast's, for its buttons. */
    readonly padding: {
      readonly start: string;
      readonly inline: string;
      readonly stacked: string;
    };
    readonly text: string;
  };
  readonly tooltip: { readonly radius: string; readonly padding: string; readonly text: string };
  readonly input: {
    /** The text box's height and line height, per `size` of `Input` and `NumberField`. */
    readonly height: {
      readonly default: string;
      readonly compact: string;
      readonly sm: string;
      readonly lg: string;
    };
    /** The corners of an `Input` (`compact` is the sidebar's and the toolbars') and of an `InputGroup`. */
    readonly radius: {
      readonly default: string;
      readonly compact: string;
      readonly group: string;
    };
  };
  /** A badge's box: height, width, padding, radius and text. */
  readonly badge: {
    readonly control: string;
    readonly default: string;
    readonly lg: string;
    readonly sm: string;
  };
  /** A key cap's box. */
  readonly kbd: string;
}

// What the components had before the glass.
const today: GlassFeedbackSizes = {
  toast: {
    width: "max-w-90",
    radius: "rounded-lg",
    padding: { start: "pl-3.5", inline: "py-3", stacked: "py-2.5" },
    text: "text-sm",
  },
  tooltip: { radius: "rounded-md", padding: "px-2 py-1", text: "text-xs" },
  input: {
    height: {
      default: "h-8.5 leading-8.5 sm:h-7.5 sm:leading-7.5",
      compact: "h-7 leading-7 sm:h-7 sm:leading-7",
      sm: "h-7.5 leading-7.5 sm:h-6.5 sm:leading-6.5",
      lg: "h-9.5 leading-9.5 sm:h-8.5 sm:leading-8.5",
    },
    radius: {
      default: "rounded-lg",
      compact: "rounded-md",
      group: "rounded-[var(--control-radius)]",
    },
  },
  badge: {
    control:
      "h-7 min-w-7 rounded-[var(--control-radius)] px-[calc(--spacing(2)-1px)] text-sm sm:h-6 sm:min-w-6 sm:text-xs",
    default:
      "h-5.5 min-w-5.5 rounded-sm px-[calc(--spacing(1)-1px)] text-sm sm:h-4.5 sm:min-w-4.5 sm:text-xs",
    lg: "h-6.5 min-w-6.5 rounded-sm px-[calc(--spacing(1.5)-1px)] text-base sm:h-5.5 sm:min-w-5.5 sm:text-sm",
    // Fractional leading rounds font metrics and raises fixed-height labels, especially under zoom.
    sm: "h-5 min-w-5 rounded-[.25rem] px-[calc(--spacing(1)-1px)] text-xs leading-none sm:h-4 sm:min-w-4 sm:text-[.625rem]",
  },
  kbd: "h-5 min-w-5 rounded px-1 text-xs",
};

// Kit shapes at today's density: the toast's 22px corners, pill fields and badges. The glass's rim,
// bend and light are drawn per design unit of height, so a corner that is rounder reads stronger.
const kitShapes: GlassFeedbackSizes = {
  toast: {
    ...today.toast,
    radius: "rounded-[22px]",
    padding: { start: "pl-4", inline: "py-3", stacked: "py-2.5" },
  },
  tooltip: { radius: "rounded-xl", padding: "px-2.5 py-1", text: "text-xs" },
  input: {
    height: today.input.height,
    radius: {
      default: "rounded-full",
      compact: "rounded-full",
      // A group that holds a textarea or a row of its own stays a box.
      group:
        "rounded-full has-[textarea]:rounded-2xl has-data-[align=block-end]:rounded-2xl has-data-[align=block-start]:rounded-2xl",
    },
  },
  badge: {
    control:
      "h-7 min-w-7 rounded-full px-[calc(--spacing(2)-1px)] text-sm sm:h-6 sm:min-w-6 sm:text-xs",
    default:
      "h-5.5 min-w-5.5 rounded-full px-[calc(--spacing(1)-1px)] text-sm sm:h-4.5 sm:min-w-4.5 sm:text-xs",
    lg: "h-6.5 min-w-6.5 rounded-full px-[calc(--spacing(1.5)-1px)] text-base sm:h-5.5 sm:min-w-5.5 sm:text-sm",
    sm: "h-5 min-w-5 rounded-full px-[calc(--spacing(1)-1px)] text-xs leading-none sm:h-4 sm:min-w-4 sm:text-[.625rem]",
  },
  kbd: "h-5 min-w-5 rounded-md px-1 text-xs",
};

// Kit sizes, laid on the S0 and S3 scale: toolbar and sidebar fields 32 tall, forms 36 (40 where a
// finger taps), the large field 40, badges the kit's 22. (A field's border adds 2px to these heights.)
const kitScale: GlassFeedbackSizes = {
  toast: { ...kitShapes.toast, padding: { start: "pl-4", inline: "py-3.5", stacked: "py-3" } },
  tooltip: { radius: "rounded-xl", padding: "px-3 py-1.5", text: "text-[13px]" },
  input: {
    height: {
      default: "h-9.5 leading-9.5 sm:h-8.5 sm:leading-8.5",
      compact: "h-7.5 leading-7.5 sm:h-7.5 sm:leading-7.5",
      sm: "h-7.5 leading-7.5 sm:h-7.5 sm:leading-7.5",
      lg: "h-11.5 leading-11.5 sm:h-9.5 sm:leading-9.5",
    },
    radius: kitShapes.input.radius,
  },
  badge: {
    control: "h-7 min-w-7 rounded-full px-2.5 text-sm sm:h-7 sm:min-w-7 sm:text-xs",
    default: "h-5.5 min-w-5.5 rounded-full px-2 text-xs",
    lg: "h-6.5 min-w-6.5 rounded-full px-2.5 text-sm",
    sm: "h-5 min-w-5 rounded-full px-1.5 text-[.6875rem] leading-none",
  },
  kbd: "h-6 min-w-6 rounded-md px-1.5 text-xs",
};

const presets = { today, kitShapes, kitScale };

export const glassFeedbackSize: GlassFeedbackSizes = presets.today;
