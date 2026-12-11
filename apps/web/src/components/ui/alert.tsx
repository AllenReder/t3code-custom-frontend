import { cva, type VariantProps } from "class-variance-authority";
import { Children, isValidElement } from "react";
import type * as React from "react";

import { cn } from "~/lib/utils";
import { STILL_GLASS_HOST, TintedGlass } from "../liquid-glass-adapters/glassStill";

// Every fill is the variant's tint mixed over the page colour, so it is opaque: the tinted glass
// draws it as it is, and the text keeps the contrast its tokens were chosen for.
const alertVariants = cva("relative rounded-xl border px-3.5 py-3 text-card-foreground text-sm", {
  defaultVariants: {
    size: "default",
    surface: "default",
    variant: "default",
  },
  variants: {
    size: {
      default: "",
      compact: "px-3 py-2 text-xs [&_[data-slot=alert-description]]:gap-2",
    },
    surface: {
      default: "",
      // The CSS look of a glass sheet, for when the glass is off.
      glass: "[:root[data-glass-disabled]_&]:alert-glass",
    },
    variant: {
      default:
        "bg-background dark:bg-[color-mix(in_srgb,var(--foreground)_4%,var(--background))] [&_svg]:text-muted-foreground",
      sidebar:
        "rounded-lg border-sidebar-border bg-sidebar-control-surface px-2 py-1.5 text-[11px] leading-4 dark:bg-[color-mix(in_srgb,var(--foreground)_4%,var(--sidebar))] [&_[data-slot=alert-description]]:block [&_[data-slot=alert-description]]:text-sidebar-muted-foreground",
      error:
        "[--alert-tint:var(--destructive)] border-error/32 bg-[color-mix(in_srgb,var(--error)_8%,var(--background))] text-error-foreground dark:bg-[color-mix(in_srgb,var(--error)_16%,var(--background))] [&_[data-slot=alert-description]]:text-error-foreground [&_svg]:text-error",
      info: "[--alert-tint:var(--info)] border-info/32 bg-[color-mix(in_srgb,var(--info)_3%,var(--background))] [&_svg]:text-info",
      success:
        "[--alert-tint:var(--success)] border-success/32 bg-[color-mix(in_srgb,var(--success)_3%,var(--background))] [&_svg]:text-success",
      warning:
        "[--alert-tint:var(--warning)] border-warning/32 bg-[color-mix(in_srgb,var(--warning)_8%,var(--background))] text-warning-foreground dark:bg-[color-mix(in_srgb,var(--warning)_16%,var(--background))] [&_[data-slot=alert-description]]:text-warning-foreground [&_svg]:text-warning",
    },
  },
});

function alertChildSlot(child: React.ReactElement): string | undefined {
  const propsSlot = (child.props as Record<string, string | undefined>)["data-slot"];
  if (propsSlot) {
    return propsSlot;
  }

  const type = child.type as { displayName?: string; name?: string };
  switch (type.displayName ?? type.name) {
    case "AlertAction":
      return "alert-action";
    case "AlertTitle":
      return "alert-title";
    case "AlertDescription":
      return "alert-description";
    default:
      return undefined;
  }
}

function Alert({
  className,
  variant,
  size,
  surface,
  controlAlignment = "center",
  children,
  ...props
}: React.ComponentProps<"div"> &
  VariantProps<typeof alertVariants> & {
    controlAlignment?: "center" | "first-line";
  }) {
  const icon: React.ReactNode[] = [];
  const content: React.ReactNode[] = [];
  const action: React.ReactNode[] = [];

  Children.forEach(children, (child) => {
    if (!isValidElement(child)) {
      content.push(child);
      return;
    }
    const slot = alertChildSlot(child);
    if (slot === "alert-action") {
      action.push(child);
    } else if (slot === "alert-title" || slot === "alert-description") {
      content.push(child);
    } else {
      icon.push(child);
    }
  });

  return (
    <div
      className={cn(alertVariants({ size, surface, variant }), className)}
      data-slot="alert"
      data-variant={variant ?? "default"}
      role="alert"
      {...STILL_GLASS_HOST}
      {...props}
    >
      <TintedGlass />
      <div
        className={cn(
          "flex flex-wrap gap-2",
          controlAlignment === "first-line" ? "items-start" : "items-center",
          controlAlignment === "first-line" &&
            action.length > 0 &&
            "min-h-7 pt-1 sm:min-h-6 sm:pt-0.5",
        )}
      >
        {icon.length > 0 && (
          <div
            className={cn(
              "flex shrink-0 items-center justify-center",
              controlAlignment === "first-line"
                ? "h-lh w-4 [&>svg]:size-4"
                : "size-4 [&>svg]:size-full",
            )}
          >
            {icon}
          </div>
        )}
        {content.length > 0 && (
          <div className="flex min-w-0 grow basis-[min(10rem,calc(100%-1.5rem))] flex-col gap-0.5">
            {content}
          </div>
        )}
        {action.length > 0 && (
          <div
            className={cn(
              "ml-auto flex shrink-0 items-center",
              controlAlignment === "first-line" ? "h-lh self-start" : "self-center",
            )}
          >
            {action}
          </div>
        )}
      </div>
    </div>
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("font-medium", className)} data-slot="alert-title" {...props} />;
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-col gap-2.5 text-muted-foreground", className)}
      data-slot="alert-description"
      {...props}
    />
  );
}

function AlertAction({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("flex gap-1", className)} data-slot="alert-action" {...props} />;
}

AlertTitle.displayName = "AlertTitle";
AlertDescription.displayName = "AlertDescription";
AlertAction.displayName = "AlertAction";

export { Alert, AlertTitle, AlertDescription, AlertAction };
