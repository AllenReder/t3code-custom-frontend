import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "~/lib/utils";
import { glassFeedbackSize } from "../liquid-glass-adapters/glassFeedbackSizes";
import {
  STILL_GLASS_FOCUS_RING,
  STILL_GLASS_HOST,
  TintedGlass,
} from "../liquid-glass-adapters/glassStill";

const badgeVariants = cva(
  `relative inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap border border-transparent font-medium outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background ${STILL_GLASS_FOCUS_RING} disabled:pointer-events-none disabled:opacity-64 [&_svg:not([class*='opacity-'])]:opacity-80 [&_svg:not([class*='size-'])]:size-3.5 sm:[&_svg:not([class*='size-'])]:size-3 [&_svg]:pointer-events-none [&_svg]:shrink-0 [button&,a&]:cursor-pointer [button&,a&]:pointer-coarse:after:absolute [button&,a&]:pointer-coarse:after:size-full [button&,a&]:pointer-coarse:after:min-h-11 [button&,a&]:pointer-coarse:after:min-w-11`,
  {
    defaultVariants: {
      size: "default",
      variant: "default",
    },
    variants: {
      size: glassFeedbackSize.badge,
      variant: {
        default: "bg-primary text-primary-foreground [button&,a&]:hover:bg-primary/90",
        destructive:
          "bg-[color-mix(in_srgb,var(--destructive)_80%,black)] text-white [button&,a&]:hover:bg-destructive/90",
        error:
          "bg-[color-mix(in_srgb,var(--destructive)_8%,var(--background))] text-destructive-foreground dark:bg-[color-mix(in_srgb,var(--destructive)_16%,var(--background))]",
        info: "bg-[color-mix(in_srgb,var(--info)_8%,var(--background))] text-info-foreground dark:bg-[color-mix(in_srgb,var(--info)_16%,var(--background))]",
        outline:
          "border-input bg-background text-foreground dark:bg-[color-mix(in_srgb,var(--foreground)_4%,var(--background))] [button&,a&]:hover:bg-accent/50 dark:[button&,a&]:hover:bg-input/48",
        secondary:
          "bg-secondary text-secondary-foreground dark:bg-[color-mix(in_srgb,var(--foreground)_4%,var(--background))] [button&,a&]:hover:bg-secondary/90",
        success:
          "bg-[color-mix(in_srgb,var(--success)_8%,var(--background))] text-success-foreground dark:bg-[color-mix(in_srgb,var(--success)_16%,var(--background))]",
        warning:
          "bg-[color-mix(in_srgb,var(--warning)_8%,var(--background))] text-warning-foreground dark:bg-[color-mix(in_srgb,var(--warning)_16%,var(--background))]",
        label:
          "bg-[color-mix(in_srgb,var(--label)_8%,var(--background))] text-[color-mix(in_srgb,var(--label)_30%,var(--color-foreground))] dark:bg-[color-mix(in_srgb,var(--label)_12%,var(--background))] dark:text-[color-mix(in_srgb,var(--label)_45%,var(--color-foreground))]",
      },
    },
  },
);

interface BadgeProps extends useRender.ComponentProps<"span"> {
  variant?: VariantProps<typeof badgeVariants>["variant"];
  size?: VariantProps<typeof badgeVariants>["size"];
}

function Badge({ className, variant, size, render, children, ...props }: BadgeProps) {
  const defaultProps = {
    children: (
      <>
        <TintedGlass />
        {children}
      </>
    ),
    className: cn(badgeVariants({ className, size, variant })),
    "data-slot": "badge",
    ...STILL_GLASS_HOST,
  };

  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(defaultProps, props),
    render,
  });
}

export { Badge, badgeVariants };
