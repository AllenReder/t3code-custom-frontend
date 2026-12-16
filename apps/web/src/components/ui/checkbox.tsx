import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { useState } from "react";

import { Checkbox as GlassCheckbox } from "~/components/liquid-glass/controls/Checkbox";
import { cn } from "~/lib/utils";
import { useGlassControls } from "./glass-controls";

const rootClassName =
  "relative inline-flex size-4.5 shrink-0 items-center justify-center rounded-[.25rem] border border-input bg-background not-dark:bg-clip-padding shadow-xs/5 outline-none transition-shadow before:pointer-events-none before:absolute before:inset-0 before:rounded-[3px] not-data-disabled:not-data-checked:not-aria-invalid:before:shadow-[0_1px_--theme(--color-black/4%)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-ring aria-invalid:border-destructive/36 focus-visible:aria-invalid:border-destructive/64 focus-visible:aria-invalid:outline-destructive/48 data-disabled:opacity-64 sm:size-4 dark:not-data-checked:bg-input/32 dark:focus-visible:aria-invalid:outline-destructive/24 dark:not-data-disabled:not-data-checked:not-aria-invalid:before:shadow-[0_-1px_--theme(--color-white/6%)] [[data-disabled],[data-checked],[aria-invalid=true]]:shadow-none";

const indicatorClassName =
  "-inset-px absolute flex items-center justify-center rounded-[.25rem] text-primary-foreground data-unchecked:hidden data-checked:bg-primary data-indeterminate:text-foreground in-[[data-slot=checkbox]:focus-visible]:inset-shadow-[0_0_0_3px_var(--background)] in-[[data-slot=checkbox]:focus-visible]:outline-2 in-[[data-slot=checkbox]:focus-visible]:outline-solid in-[[data-slot=checkbox]:focus-visible]:-outline-offset-2 in-[[data-slot=checkbox]:focus-visible]:outline-inherit";

const variantClassNames = {
  default: "",
  contrast: "border-foreground/55",
};

type CheckboxVariant = keyof typeof variantClassNames;
type CheckboxSize = "sm" | "md" | "lg";
type CheckboxProps = CheckboxPrimitive.Root.Props & {
  variant?: CheckboxVariant;
  size?: CheckboxSize;
};

function SolidCheckbox({ className, variant = "default", ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive.Root
      className={cn(rootClassName, variantClassNames[variant], className)}
      data-slot="checkbox"
      {...props}
    >
      {/* Keep an inner gap in the focus outline. Explicit glyph colors resist row icon-muting rules. */}
      <CheckboxPrimitive.Indicator
        className={indicatorClassName}
        data-slot="checkbox-indicator"
        render={(props, state) => (
          <span {...props}>
            {state.indeterminate ? (
              <svg
                className="size-3.5 text-current sm:size-3"
                fill="none"
                height="24"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="3"
                viewBox="0 0 24 24"
                width="24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="M5.252 12h13.496" />
              </svg>
            ) : (
              <svg
                className="size-3.5 text-current sm:size-3"
                fill="none"
                height="24"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="3"
                viewBox="0 0 24 24"
                width="24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="M5.252 12.7 10.2 18.63 18.748 5.37" />
              </svg>
            )}
          </span>
        )}
      />
    </CheckboxPrimitive.Root>
  );
}

function supportsGlass(props: CheckboxProps) {
  return (
    !props.indeterminate &&
    props.render === undefined &&
    !props.readOnly &&
    !props.required &&
    props.form === undefined &&
    props.value === undefined &&
    props.uncheckedValue === undefined &&
    props.parent === undefined &&
    props.inputRef === undefined &&
    props.tabIndex === undefined &&
    typeof props.style !== "function" &&
    !(props.checked !== undefined && !props.disabled && props.onCheckedChange === undefined)
  );
}

function GlassCheckboxControl({
  className,
  variant: _variant,
  size = "sm",
  checked,
  defaultChecked,
  onCheckedChange,
  disabled = false,
  name,
  id,
  style,
  onMouseDown,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  "aria-labelledby": ariaLabelledBy,
  "aria-invalid": ariaInvalid,
  "aria-required": ariaRequired,
  ...props
}: CheckboxProps) {
  const controlled = checked !== undefined;
  const [uncontrolledChecked, setUncontrolledChecked] = useState(Boolean(defaultChecked));

  return (
    <span
      className={cn("inline-flex shrink-0", className)}
      data-slot="checkbox"
      style={typeof style === "function" ? undefined : style}
      onMouseDown={onMouseDown}
      {...props}
    >
      <GlassCheckbox
        checked={controlled ? Boolean(checked) : uncontrolledChecked}
        onChange={(next) => {
          if (!controlled) setUncontrolledChecked(next);
          onCheckedChange?.(next, undefined as never);
        }}
        disabled={disabled}
        label=""
        size={size}
        {...(id !== undefined ? { id } : {})}
        {...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {})}
        {...(ariaDescribedBy !== undefined ? { "aria-describedby": ariaDescribedBy } : {})}
        {...(ariaLabelledBy !== undefined ? { "aria-labelledby": ariaLabelledBy } : {})}
        {...(ariaInvalid !== undefined ? { "aria-invalid": ariaInvalid } : {})}
        {...(ariaRequired !== undefined ? { "aria-required": ariaRequired } : {})}
        {...(name ? { name } : {})}
      />
    </span>
  );
}

function Checkbox(props: CheckboxProps) {
  const glass = useGlassControls();
  return glass && supportsGlass(props) ? (
    <GlassCheckboxControl {...props} />
  ) : (
    <SolidCheckbox {...props} />
  );
}

// Checkbox's look without its hidden input, for a row that is itself the button.
function CheckboxMark({
  checked,
  variant = "default",
}: {
  checked: boolean;
  variant?: CheckboxVariant;
}) {
  const state = checked ? { "data-checked": "" } : { "data-unchecked": "" };
  return (
    <span
      aria-hidden
      className={cn(rootClassName, variantClassNames[variant])}
      data-slot="checkbox"
      {...state}
    >
      <span className={indicatorClassName} data-slot="checkbox-indicator" {...state}>
        <svg
          className="size-3.5 text-current sm:size-3"
          fill="none"
          height="24"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3"
          viewBox="0 0 24 24"
          width="24"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path d="M5.252 12.7 10.2 18.63 18.748 5.37" />
        </svg>
      </span>
    </span>
  );
}

export { Checkbox, CheckboxMark };
