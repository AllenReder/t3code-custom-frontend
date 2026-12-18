import { useGT } from "gt-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "~/lib/utils";
import { GlassButtonGroup } from "../liquid-glass/glass-button-group";
import { GlassButtons } from "../ui/button";
import { TimelineRowTimestamp } from "./TimelineRowParts";

export function MessageActions({ className, children, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cn(
        "flex items-center gap-2 overflow-clip text-xs tabular-nums [overflow-clip-margin:6px]",
        className,
      )}
    >
      <GlassButtons value>{children}</GlassButtons>
    </div>
  );
}

export function MessageActionGroup({
  children,
  moves,
  send,
}: {
  children: ReactNode;
  moves?: ReactNode;
  send?: ReactNode;
}) {
  const gt = useGT();
  const glass = { size: "sm", material: "clear", live: true } as const;
  const label = gt`Message actions`;
  if (!moves && !send) {
    return (
      <GlassButtonGroup {...glass} aria-label={label} className="not-has-[button]:hidden">
        {children}
      </GlassButtonGroup>
    );
  }

  return (
    <GlassButtonGroup aria-label={label} className={moves ? "@max-[24rem]/queued:contents!" : ""}>
      {moves && (
        <div className="flex" data-queue-moves data-glass-reveal>
          <GlassButtonGroup {...glass}>{moves}</GlassButtonGroup>
        </div>
      )}
      {send && <GlassButtonGroup {...glass}>{send}</GlassButtonGroup>}
      <GlassButtonGroup {...glass}>{children}</GlassButtonGroup>
    </GlassButtonGroup>
  );
}

export const messageLabelClassName =
  "inline-flex min-h-7 items-center gap-1 rounded-full bg-(--background)/(--glass-opacity) px-2 text-muted-foreground backdrop-blur-(--glass-blur) backdrop-saturate-(--glass-saturation) sm:min-h-6";

export function MessageTimestamp(
  props: Pick<ComponentProps<typeof TimelineRowTimestamp>, "createdAt" | "timestampFormat">,
) {
  return (
    <TimelineRowTimestamp {...props} alwaysVisible className={cn(messageLabelClassName, "me-0")} />
  );
}
