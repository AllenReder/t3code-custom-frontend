import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { mergeProps } from "@base-ui/react/merge-props";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import { useState } from "react";

import { cn } from "~/lib/utils";
import { GlassCapCanvas, GlassCapScene } from "../liquid-glass-adapters/glassCap";
import { GLASS_FOCUS_RING } from "../liquid-glass-adapters/glassControl";
import { glassControlSize } from "../liquid-glass-adapters/glassControlSizes";

function RadioGroup({ className, ...props }: RadioGroupPrimitive.Props) {
  return (
    <RadioGroupPrimitive
      className={cn("flex flex-col gap-3", className)}
      data-slot="radio-group"
      {...props}
    />
  );
}

function Radio({ className, ...props }: RadioPrimitive.Root.Props) {
  const [glass] = useState(() => new GlassCapScene());
  const invalid = props["aria-invalid"] === true || props["aria-invalid"] === "true";
  return (
    <RadioPrimitive.Root
      className={cn(
        glassControlSize.radio,
        "relative inline-flex shrink-0 items-center justify-center rounded-full border border-foreground/55 bg-background not-dark:bg-clip-padding shadow-xs/5 outline-none transition-shadow before:pointer-events-none before:absolute before:inset-0 before:rounded-full not-data-disabled:not-data-checked:not-aria-invalid:before:shadow-[0_1px_--theme(--color-black/4%)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-ring aria-invalid:border-destructive/36 focus-visible:aria-invalid:border-destructive/64 focus-visible:aria-invalid:outline-destructive/48 data-disabled:opacity-64 dark:not-data-checked:bg-input/32 dark:focus-visible:aria-invalid:outline-destructive/24 dark:not-data-disabled:not-data-checked:not-aria-invalid:before:shadow-[0_-1px_--theme(--color-white/6%)] [[data-disabled],[data-checked],[aria-invalid=true]]:shadow-none data-glass-drawn:border-transparent! data-glass-drawn:bg-transparent! data-glass-drawn:shadow-none! data-glass-drawn:before:hidden!",
        GLASS_FOCUS_RING,
        className,
      )}
      data-slot="radio"
      {...props}
      render={
        props.render ??
        ((rootProps, state) => (
          <span {...mergeProps(rootProps, glass.handlers)}>
            {rootProps.children}
            <GlassCapCanvas
              scene={glass}
              shape="circle"
              mark="dot"
              on={state.checked}
              invalid={invalid || state.valid === false}
              contrast={false}
            />
          </span>
        ))
      }
    >
      <RadioPrimitive.Indicator
        className="in-data-glass-drawn:hidden -inset-px absolute flex size-4.5 items-center justify-center rounded-full before:size-2 before:rounded-full before:bg-primary-foreground data-unchecked:hidden data-checked:bg-primary sm:size-4 sm:before:size-1.5 in-[[data-slot=radio]:focus-visible]:inset-shadow-[0_0_0_3px_var(--background)] in-[[data-slot=radio]:focus-visible]:outline-2 in-[[data-slot=radio]:focus-visible]:outline-solid in-[[data-slot=radio]:focus-visible]:-outline-offset-2 in-[[data-slot=radio]:focus-visible]:outline-inherit"
        data-slot="radio-indicator"
      />
    </RadioPrimitive.Root>
  );
}

export { RadioGroup, Radio, Radio as RadioGroupItem };
