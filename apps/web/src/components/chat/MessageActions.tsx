import { useGT } from "gt-react";
import type { LegendListRef } from "@legendapp/list/react";
import {
  createContext,
  use,
  useEffect,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react";
import { GLASS_SCROLL_SETTLE_MS } from "~/hooks/useLiveWhileScrolledBehind";
import { cn } from "~/lib/utils";
import { GlassButtonGroup } from "../liquid-glass/glass-button-group";
import { GlassButtons } from "../ui/button";
import { TimelineRowTimestamp } from "./TimelineRowParts";

const TimelineScrolling = createContext(false);

export function TimelineGlass({
  listRef,
  children,
}: {
  listRef: RefObject<LegendListRef | null>;
  children: ReactNode;
}) {
  const [live, setLive] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the buttons move with this list, including when it follows a streaming turn at the end
  useEffect(() => {
    const list = listRef.current?.getScrollableNode();
    const view = list?.ownerDocument.defaultView;
    if (!list || !view) return;
    let timer = 0;
    const onScroll = () => {
      if (!timer) setLive(true);
      view.clearTimeout(timer);
      timer = view.setTimeout(() => {
        timer = 0;
        setLive(false);
      }, GLASS_SCROLL_SETTLE_MS);
    };
    list.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      list.removeEventListener("scroll", onScroll);
      view.clearTimeout(timer);
    };
  }, [listRef]);
  return <TimelineScrolling value={live}>{children}</TimelineScrolling>;
}

export function MessageActions({ className, children, ...props }: ComponentProps<"div">) {
  const live = use(TimelineScrolling);
  return (
    <div
      {...props}
      className={cn(
        "flex items-center gap-2 overflow-clip text-xs tabular-nums [overflow-clip-margin:6px]",
        className,
      )}
    >
      <GlassButtons value={live ? "live" : true}>{children}</GlassButtons>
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
  const live = use(TimelineScrolling);
  const glass = { size: "sm", material: "clear", live } as const;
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
