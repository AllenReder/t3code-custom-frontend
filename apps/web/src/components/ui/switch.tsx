import { mergeProps } from "@base-ui/react/merge-props";
import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { useState } from "react";

import { cn } from "~/lib/utils";
import { GLASS_FOCUS_RING } from "../liquid-glass-adapters/glassControl";
import { glassControlSize } from "../liquid-glass-adapters/glassControlSizes";
import { GlassSwitchCanvas, GlassSwitchScene } from "../liquid-glass-adapters/glassSwitch";

function Switch({
  className,
  size = "default",
  mixed = false,
  ...props
}: SwitchPrimitive.Root.Props & { size?: "default" | "sm"; mixed?: boolean }) {
  const [glass] = useState(() => new GlassSwitchScene());
  return (
    <SwitchPrimitive.Root
      className={cn(
        "relative inline-flex h-[calc(var(--thumb-size)+2px)] w-[calc(var(--thumb-size)*2-2px)] shrink-0 cursor-pointer touch-pan-y items-center rounded-full p-[2px] outline-none transition-[background-color,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background data-checked:bg-primary data-unchecked:bg-input data-disabled:cursor-not-allowed data-disabled:opacity-64 data-[mixed]:bg-input data-glass-drawn:bg-transparent! data-glass-drawn:focus-visible:shadow-none!",
        glassControlSize.switch[size],
        GLASS_FOCUS_RING,
        className,
      )}
      data-size={size}
      data-slot="switch"
      data-mixed={mixed ? "" : undefined}
      // Base UI overwrites aria-checked even with undefined; pass it only for mixed state.
      {...(mixed ? { "aria-checked": "mixed" as const } : {})}
      {...props}
      onCheckedChange={(checked, details) => {
        if (glass.takeClickVeto()) {
          details.cancel();
          return;
        }
        props.onCheckedChange?.(checked, details);
      }}
      render={
        props.render ??
        ((rootProps, state) => (
          <span {...mergeProps(rootProps, glass.handlers)}>
            {rootProps.children}
            <GlassSwitchCanvas
              scene={glass}
              checked={state.checked}
              mixed={mixed}
              disabled={state.disabled}
              readOnly={state.readOnly}
            />
          </span>
        ))
      }
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "pointer-events-none block size-[calc(var(--thumb-size)-2px)] shrink-0 origin-left in-[[role=switch]:active,[data-slot=label]:active,[data-slot=field-label]:active]:not-data-disabled:scale-x-110 in-[[role=switch]:active,[data-slot=label]:active,[data-slot=field-label]:active]:rounded-[var(--thumb-size)/calc(var(--thumb-size)*1.1)] rounded-(--thumb-size) bg-background shadow-sm/5 dark:data-unchecked:bg-muted-foreground [transition:translate_.15s,border-radius_.15s,scale_.1s_.1s,transform-origin_.15s] data-checked:origin-right data-checked:translate-x-[calc(var(--thumb-size)-4px)] in-data-glass-drawn:hidden",
          mixed &&
            "translate-x-[calc((var(--thumb-size)-4px)/2)] opacity-70 data-checked:translate-x-[calc((var(--thumb-size)-4px)/2)]",
        )}
        data-slot="switch-thumb"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
