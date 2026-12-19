import type { ComponentProps } from "react";

import { Switch as GlassSwitch } from "~/components/liquid-glass/controls/Switch";
import { cn } from "~/lib/utils";

type ControlProps = {
  checked?: boolean | undefined;
  onCheckedChange?: ((checked: boolean) => void) | undefined;
  disabled?: boolean | undefined;
  id?: string | undefined;
  name?: string | undefined;
  size?: "default" | "sm" | undefined;
  mixed?: boolean | undefined;
  "aria-label"?: string | undefined;
  "aria-labelledby"?: string | undefined;
  "aria-describedby"?: string | undefined;
};

// Everything else lands on the host span: a tooltip clones the switch with its pointer and focus
// handlers and a ref, and those must reach the DOM.
type SwitchProps = ControlProps & Omit<ComponentProps<"span">, keyof ControlProps | "children">;

// The kit's 22px switch matches the app's previous control; 28px reads too large in rows.
const glassSizes = { default: "sm", sm: "xs" } as const;

function Switch({
  className,
  checked,
  onCheckedChange,
  size = "default",
  disabled,
  id,
  name,
  mixed,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  ...hostProps
}: SwitchProps) {
  return (
    <span
      {...hostProps}
      className={cn("inline-flex shrink-0", className)}
      data-size={size}
      data-mixed={mixed ? "" : undefined}
    >
      <GlassSwitch
        checked={Boolean(checked)}
        label=""
        size={glassSizes[size]}
        {...(mixed ? { mixed } : {})}
        {...(disabled ? { disabled } : {})}
        {...(id !== undefined ? { id } : {})}
        {...(name ? { name } : {})}
        {...(onCheckedChange ? { onChange: onCheckedChange } : {})}
        {...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {})}
        {...(ariaLabelledBy !== undefined ? { "aria-labelledby": ariaLabelledBy } : {})}
        {...(ariaDescribedBy !== undefined ? { "aria-describedby": ariaDescribedBy } : {})}
      />
    </span>
  );
}

export { Switch };
