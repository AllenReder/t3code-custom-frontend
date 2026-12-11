/**
 * The sizes of the glass controls, in one place (S5). Each entry is the Tailwind box of the control's
 * host; the canvas takes its geometry from the measured host, so a call site that overrides a size
 * still gets glass that fits. `glassControlSize` is the choice in force.
 */
interface GlassControlSizes {
  readonly switch: { readonly default: string; readonly sm: string };
  readonly checkbox: string;
  readonly radio: string;
  /** Height of the effort stepper's track. */
  readonly effort: string;
}

// The 20 and 16px thumbs are the mobile and desktop sizes today's switch takes from its breakpoint.
const today: GlassControlSizes = {
  switch: {
    default: "[--thumb-size:--spacing(5)] sm:[--thumb-size:--spacing(4)]",
    sm: "[--thumb-size:--spacing(4)] sm:[--thumb-size:--spacing(3.5)]",
  },
  checkbox: "size-4.5 sm:size-4",
  radio: "size-4.5 sm:size-4",
  effort: "h-8.5",
};

// Kit sm: switch track 22, boxes 18. The switch keeps the kit's 137:60 track.
const kitSm: GlassControlSizes = {
  switch: { default: "h-[22px] w-[50px]", sm: "h-[18px] w-[41px]" },
  checkbox: "size-[18px]",
  radio: "size-[18px]",
  effort: "h-7",
};

// Kit md: switch track 28, boxes 22.
const kitMd: GlassControlSizes = {
  switch: { default: "h-[28px] w-[64px]", sm: "h-[22px] w-[50px]" },
  checkbox: "size-[22px]",
  radio: "size-[22px]",
  effort: "h-8",
};

const presets = { today, kitSm, kitMd };

export const glassControlSize: GlassControlSizes = presets.today;
