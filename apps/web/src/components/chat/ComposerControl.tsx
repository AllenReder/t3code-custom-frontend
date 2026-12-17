import { mergeProps } from "@base-ui/react/merge-props";
import { Select as SelectPrimitive } from "@base-ui/react/select";
import { useRender } from "@base-ui/react/use-render";
import { use, type ComponentType, type ReactNode, type SVGProps } from "react";

import { cn } from "~/lib/utils";
import { GLASS_FIELD_FROST } from "~/liquidGlassTheme";
import { GlassLayer } from "../liquid-glass/glass-layer";
import { ContextStripGlassLive } from "./ComposerSurface";

export type ComposerControlSize = "sm" | "xs";

function composerControlClassName(size: ComposerControlSize, className?: string, glass = false) {
  return cn(
    "relative inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-(--control-radius) border border-transparent text-base outline-none hover:bg-accent data-pressed:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-64 data-disabled:pointer-events-none data-disabled:opacity-64 pointer-coarse:after:absolute pointer-coarse:after:size-full pointer-coarse:after:min-h-11 pointer-coarse:after:min-w-11 [&:active:not([aria-haspopup])]:scale-[0.97] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:-mx-0.5 [&_svg[data-composer-control-icon]]:mx-0",
    "[&_:is([data-composer-control-label],[data-chat-provider-model-picker-label])]:[text-box:trim-both_cap_alphabetic] supports-[text-box:trim-both_cap_alphabetic]:[&_:is([data-composer-control-label],[data-chat-provider-model-picker-label])]:py-1.5",
    size === "xs"
      ? "h-7 gap-1 has-[[data-composer-label]]:gap-1.5 px-1.75 font-normal text-foreground/70 text-sm hover:text-foreground dark:text-muted-foreground sm:h-6 sm:text-xs [&_svg:not([class*='size-'])]:size-4 sm:[&_svg:not([class*='size-'])]:size-3.5 [&_svg]:mx-0 [&_svg[data-composer-control-chevron]]:ms-0 [&_svg[data-composer-control-chevron]]:-me-1"
      : "h-7 gap-1.5 px-2 font-medium text-foreground/80 [&_svg:not([class*='text-'])]:text-muted-foreground hover:text-foreground sm:text-sm [&_svg:not([class*='size-'])]:size-4.5 sm:[&_svg:not([class*='size-'])]:size-4",
    "aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-pressed:hover:bg-accent/80",
    glass && "rounded-full",
    className,
  );
}

type ComposerControlProps = useRender.ComponentProps<"button"> & {
  size?: ComposerControlSize;
};

// The extra-small controls of the composer's context row (environment, workspace, branch) are
// capsules of liquid glass with the field frost, live while the chat scrolls behind the row
// (`live` is null outside the row). The glass layer must be the host's first child.
const isGlass = (size: ComposerControlSize, live: boolean | null): live is boolean =>
  size === "xs" && live !== null;
const glassProps = (size: ComposerControlSize, children: ReactNode, live: boolean | null) =>
  isGlass(size, live)
    ? {
        "data-glass-host": "",
        children: (
          <>
            <GlassLayer material="clear" blur={GLASS_FIELD_FROST.blur} live={live} />
            {children}
          </>
        ),
      }
    : { children };

export function ComposerControl({
  className,
  size = "sm",
  render,
  children,
  ...props
}: ComposerControlProps) {
  const live = use(ContextStripGlassLive);
  const defaultProps = {
    className: composerControlClassName(size, className, isGlass(size, live)),
    type: render ? undefined : ("button" as const),
  };
  return useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(defaultProps, props, glassProps(size, children, live)),
    render,
  });
}

export function ComposerControlIcon({
  icon: Icon,
  className,
  opticalSize = "default",
  size = "sm",
}: {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  className?: string | undefined;
  opticalSize?: "default" | "large";
  size?: ComposerControlSize;
}) {
  return (
    <Icon
      aria-hidden="true"
      className={cn(
        "shrink-0",
        size === "xs" ? "size-3" : opticalSize === "large" ? "size-4.5" : "size-4",
        className,
      )}
      data-composer-control-icon
    />
  );
}

export function ComposerSelectControl({
  className,
  children,
  size = "sm",
  ...props
}: Omit<SelectPrimitive.Trigger.Props, "className"> & {
  className?: string | undefined;
  size?: ComposerControlSize;
}) {
  const live = use(ContextStripGlassLive);
  return (
    <SelectPrimitive.Trigger
      className={composerControlClassName(size, className, isGlass(size, live))}
      {...props}
      {...glassProps(size, children, live)}
    />
  );
}
