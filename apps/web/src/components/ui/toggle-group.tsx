import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import type { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group";
import type { VariantProps } from "class-variance-authority";
import * as React from "react";

import { GlassLens } from "~/components/liquid-glass/glass-lens";
import { cn } from "~/lib/utils";
import { Toggle as ToggleComponent, type toggleVariants } from "~/components/ui/toggle";

/**
 * The segmented control's size, read from custom properties a group can override. The track is a
 * pill (half an item plus the inset) at every item height, and the item's corners are the track's
 * minus the inset, so the two stay concentric.
 */
const SEGMENTED_SIZE =
  "[--segmented-item-h:1.75rem] [--segmented-item-px:0.75rem] [--segmented-inset:0.125rem] [--segmented-radius:calc(var(--segmented-item-h)_/_2_+_var(--segmented-inset))]";

const SEGMENTED_ITEM_HEIGHT = {
  compact: "[--segmented-item-h:1.75rem]",
  default: "[--segmented-item-h:2.25rem] sm:[--segmented-item-h:2rem]",
  lg: "[--segmented-item-h:2.5rem] sm:[--segmented-item-h:2.25rem]",
  segmented: "",
  sm: "[--segmented-item-h:2rem] sm:[--segmented-item-h:1.75rem]",
  xs: "[--segmented-item-h:1.75rem] sm:[--segmented-item-h:1.5rem]",
} as const;

type GroupContextValue = VariantProps<typeof toggleVariants> & { readonly radio: boolean };

const ToggleGroupContext = React.createContext<GroupContextValue>({
  size: "default",
  variant: "default",
  radio: false,
});

type ToggleGroupProps = Omit<
  ToggleGroupPrimitive.Props,
  "render" | "className" | "style" | "defaultValue" | "onValueChange"
> &
  VariantProps<typeof toggleVariants> & {
    className?: string | undefined;
    style?: React.CSSProperties | undefined;
    onValueChange?: ((value: string[]) => void) | undefined;
  };

// A segmented group picks one value, so it is a radio group: one tab stop, arrows select.
function ToggleGroup({
  className,
  variant = "segmented",
  size: sizeProp,
  orientation = "horizontal",
  multiple,
  loopFocus,
  children,
  ...props
}: ToggleGroupProps) {
  const size =
    sizeProp === undefined ? (variant === "segmented" ? "segmented" : "default") : sizeProp;
  const radio = variant === "segmented" && !multiple;
  const value = { size, variant, radio };
  if (radio) {
    return (
      <SegmentedGroup
        className={className}
        orientation={orientation}
        size={size ?? "segmented"}
        {...props}
      >
        <ToggleGroupContext value={value}>{children}</ToggleGroupContext>
      </SegmentedGroup>
    );
  }
  return (
    <ToggleGroupPrimitive
      className={cn(
        "flex w-fit *:focus-visible:z-10 dark:*:[[data-slot=separator]:has(+[data-slot=toggle]:hover)]:before:bg-input/64 dark:*:[[data-slot=separator]:has(+[data-slot=toggle][data-pressed])]:before:bg-input dark:*:[[data-slot=toggle]:hover+[data-slot=separator]]:before:bg-input/64 dark:*:[[data-slot=toggle][data-pressed]+[data-slot=separator]]:before:bg-input",
        orientation === "horizontal"
          ? "*:pointer-coarse:after:min-w-auto"
          : "*:pointer-coarse:after:min-h-auto",
        variant === "segmented"
          ? "gap-0.5 rounded-lg bg-input/40 p-0.5"
          : variant === "default"
            ? "gap-0.5"
            : orientation === "horizontal"
              ? "*:not-first:not-data-[slot=separator]:before:-start-[0.5px] *:not-last:not-data-[slot=separator]:before:-end-[0.5px] *:not-first:rounded-s-none *:not-last:rounded-e-none *:not-first:border-s-0 *:not-last:border-e-0 *:not-first:before:rounded-s-none *:not-last:before:rounded-e-none"
              : "*:not-first:not-data-[slot=separator]:before:-top-[0.5px] *:not-last:not-data-[slot=separator]:before:-bottom-[0.5px] flex-col *:not-first:rounded-t-none *:not-last:rounded-b-none *:not-first:border-t-0 *:not-last:border-b-0 *:not-first:before:rounded-t-none *:not-last:before:rounded-b-none *:data-[slot=toggle]:not-last:before:hidden dark:*:last:before:hidden dark:*:first:before:block",
        className,
      )}
      data-size={size}
      data-slot="toggle-group"
      data-variant={variant}
      loopFocus={loopFocus}
      multiple={multiple}
      orientation={orientation}
      {...props}
    >
      <ToggleGroupContext value={value}>{children}</ToggleGroupContext>
    </ToggleGroupPrimitive>
  );
}

// Controlled only: the lens slides when `value` changes.
function SegmentedGroup({
  className,
  size,
  orientation,
  value,
  onValueChange,
  children,
  ...props
}: Omit<ToggleGroupProps, "variant" | "multiple" | "loopFocus" | "size" | "orientation"> & {
  size: NonNullable<ToggleGroupProps["size"]>;
  orientation: NonNullable<ToggleGroupProps["orientation"]>;
}) {
  const selected = value?.[0] ?? null;
  return (
    <RadioGroupPrimitive
      aria-orientation={orientation}
      className={cn(
        "relative isolate flex w-fit gap-(--segmented-inset) rounded-(--segmented-radius) bg-input/40 p-(--segmented-inset)",
        SEGMENTED_SIZE,
        SEGMENTED_ITEM_HEIGHT[size],
        className,
      )}
      data-glass-host=""
      data-size={size}
      data-slot="toggle-group"
      data-variant="segmented"
      value={selected}
      onValueChange={(next) => onValueChange?.(next === null ? [] : [next])}
      {...props}
    >
      <GlassLens orientation={orientation} value={selected} />
      {children}
    </RadioGroupPrimitive>
  );
}

function Toggle({
  className,
  children,
  variant,
  size,
  ...props
}: TogglePrimitive.Props & VariantProps<typeof toggleVariants>) {
  const context = React.use(ToggleGroupContext);

  const { value } = props;

  if (context.radio && value !== undefined) {
    // Base UI types a radio's element as a span and a toggle's as a button; no prop here differs.
    const radioProps = props as RadioPrimitive.Root.Props<string>;
    return (
      <RadioPrimitive.Root
        {...radioProps}
        value={value}
        className={cn(
          "relative isolate inline-flex h-(--segmented-item-h) shrink-0 cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-[calc(var(--segmented-radius)-var(--segmented-inset))] px-(--segmented-item-px) font-medium text-muted-foreground text-xs outline-none transition-colors [[data-glass-moving]_&]:transition-none not-data-checked:not-data-disabled:hover:bg-background/55 not-data-checked:not-data-disabled:hover:text-foreground dark:not-data-checked:not-data-disabled:hover:bg-input/32 data-checked:text-foreground [[data-glass-traveling]_&]:data-checked:text-muted-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background data-disabled:pointer-events-none data-disabled:opacity-64 aria-disabled:opacity-64 pointer-coarse:after:absolute pointer-coarse:after:size-full pointer-coarse:after:min-h-11 [&_svg]:-mx-0.5 [&_svg:not([class*='opacity-'])]:opacity-80 [&_svg:not([class*='size-'])]:size-4.5 sm:[&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0",
          className,
        )}
        data-slot="toggle"
        render={(renderProps, state) => (
          <span {...renderProps}>
            {state.checked ? (
              <span
                aria-hidden
                className="-z-10 absolute inset-0 rounded-[inherit] bg-background shadow-xs/10 dark:bg-input/72 [[data-glass-moving]_&]:opacity-0"
                data-glass-highlight=""
              />
            ) : null}
            {renderProps.children}
          </span>
        )}
      >
        {children}
      </RadioPrimitive.Root>
    );
  }

  const resolvedVariant = variant ?? context.variant;
  const resolvedSize = size ?? context.size;

  return (
    <ToggleComponent
      className={className}
      data-size={resolvedSize}
      data-variant={resolvedVariant}
      size={resolvedSize}
      variant={resolvedVariant}
      {...props}
    >
      {children}
    </ToggleComponent>
  );
}

export { ToggleGroup, Toggle, Toggle as ToggleGroupItem };
