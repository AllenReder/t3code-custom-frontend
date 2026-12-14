import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { useLayoutEffect, useRef } from "react";

import { Switch as GlassSwitch } from "~/components/liquid-glass/controls/Switch";
import { cn } from "~/lib/utils";

type SwitchProps = Omit<SwitchPrimitive.Root.Props, "onCheckedChange"> & {
  onCheckedChange?: (checked: boolean) => void;
  size?: "default" | "sm";
  mixed?: boolean;
};

function Switch({
  className,
  mixed = false,
  checked,
  onCheckedChange,
  disabled,
  id,
  name,
  onMouseDown,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
}: SwitchProps) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const mixedRef = useRef(false);

  // UI SDK's switch keeps the button; the kit has no props for these, so pass them through the DOM.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the kit's button in step with the primitive's accessibility props.
  useLayoutEffect(() => {
    const button = hostRef.current?.querySelector<HTMLElement>('[role="switch"]');
    if (!button) return;
    if (id) button.id = id;
    if (ariaLabel) button.setAttribute("aria-label", ariaLabel);
    else button.removeAttribute("aria-label");
    if (ariaDescribedBy) button.setAttribute("aria-describedby", ariaDescribedBy);
    else button.removeAttribute("aria-describedby");
    if (mixed) button.setAttribute("aria-checked", "mixed");
    else if (mixedRef.current) button.setAttribute("aria-checked", String(Boolean(checked)));
    mixedRef.current = mixed;
  });

  return (
    <span
      ref={hostRef}
      className={cn("inline-flex shrink-0", className)}
      data-mixed={mixed ? "" : undefined}
      onMouseDown={onMouseDown}
    >
      <GlassSwitch
        checked={Boolean(checked)}
        label=""
        {...(disabled ? { disabled: true } : {})}
        {...(name ? { name } : {})}
        {...(onCheckedChange ? { onChange: onCheckedChange } : {})}
        // The kit's 22px switch matches the app's previous control; 28px reads too large in rows.
        size="sm"
      />
    </span>
  );
}

export { Switch };
