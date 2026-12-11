// The kit's sm sizes (switch track 22, boxes 18), with the effort stepper's track at 32 to match the
// segmented control. `--thumb-size` and `--switch-travel` give the CSS look, before the first frame
// and under `data-glass-disabled`, the same box. The canvas takes its geometry from the measured host.
export const glassControlSize = {
  switch: {
    default: "h-[22px] w-[50px] [--thumb-size:20px] [--switch-travel:28px]",
    sm: "h-[18px] w-[41px] [--thumb-size:16px] [--switch-travel:23px]",
  },
  checkbox: "size-[18px]",
  radio: "size-[18px]",
  effort: "h-8",
} as const;
