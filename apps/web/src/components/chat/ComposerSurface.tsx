import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import {
  createContext,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type RefObject,
} from "react";

import { cn } from "~/lib/utils";
import { GlassCard } from "../liquid-glass/glass-card";

function Shell({
  contextRow = false,
  className,
  ...props
}: ComponentProps<"div"> & { contextRow?: boolean }) {
  return (
    <div
      data-slot="composer-shell"
      data-context-row={contextRow || undefined}
      className={cn(
        "@container/composer-surface group/composer-surface relative isolate mx-auto w-full max-w-(--chat-content-max-width)",
        "[--chat-composer-drawer-inset:1.375rem] [--chat-composer-glass-surface:var(--card)] [--chat-composer-outline:rgb(0_0_0/8%)] [--chat-composer-contrast-outline:color-mix(in_srgb,var(--chat-composer-outline),var(--foreground)_var(--appearance-contrast-border-boost))]",
        "dark:[--chat-composer-glass-surface:var(--surface-raised)] dark:[--chat-composer-highlight:rgb(255_255_255/3%)] dark:[--chat-composer-outline:color-mix(in_srgb,var(--color-white)_5%,transparent)]",
        "[html[data-theme-id]_&]:[--chat-composer-glass-surface:var(--app-theme-surface-raised)] [html[data-theme-id]_&]:[--chat-composer-outline:var(--app-theme-toolbar-border)]",
        "dark:[html[data-theme-id]:not([data-theme-id=t3-chat])_&]:[--chat-composer-highlight:color-mix(in_srgb,var(--app-theme-input)_12%,transparent)] dark:[html[data-theme-id]:not([data-theme-id=t3-chat])_&]:[--chat-composer-outline:color-mix(in_srgb,var(--app-theme-input)_30%,var(--background))]",
        "dark:[html[data-theme-id=t3-chat]_&]:[--chat-composer-highlight:color-mix(in_srgb,#432d48_12%,transparent)] dark:[html[data-theme-id=t3-chat]_&]:[--chat-composer-outline:#241e28]",
        "before:pointer-events-none before:absolute before:inset-0 before:z-0 before:rounded-composer before:bg-(--chat-composer-glass-surface)/(--glass-opacity) before:backdrop-blur-(--glass-blur) before:backdrop-saturate-(--glass-saturation)",
        "not-supports-[((backdrop-filter:blur(1px))_or_(-webkit-backdrop-filter:blur(1px)))]:before:bg-(--chat-composer-glass-surface)",
        "has-data-[composer-banner-surface=attached]:before:hidden",
        // With a context row below there is no pane: the card paints its own raised glass (see
        // Host), and the row's controls and labels bring their own (see ContextStrip).
        "data-context-row:before:hidden",
        className,
      )}
      {...props}
    />
  );
}

const outlineClasses =
  "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:border after:border-(--chat-composer-contrast-outline) dark:after:inset-shadow-2xs dark:after:inset-shadow-(color:--chat-composer-highlight)";

function Host({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="composer-host"
      className={cn(
        "relative z-10 w-full rounded-composer after:z-1",
        "group-data-context-row/composer-surface:before:pointer-events-none group-data-context-row/composer-surface:before:absolute group-data-context-row/composer-surface:before:inset-0 group-data-context-row/composer-surface:before:-z-1 group-data-context-row/composer-surface:before:rounded-composer group-data-context-row/composer-surface:before:bg-(--chat-composer-glass-surface)/(--glass-opacity) group-data-context-row/composer-surface:before:backdrop-blur-(--glass-blur) group-data-context-row/composer-surface:before:backdrop-saturate-(--glass-saturation)",
        outlineClasses,
        "group-has-data-[composer-banner-surface=attached]/composer-surface:before:hidden group-has-data-[composer-banner-surface=attached]/composer-surface:after:hidden",
        className,
      )}
      {...props}
    />
  );
}

function composerMainSurfaceClassName(className?: string) {
  return cn(
    // The glass card brings a 1px border of its own, in place of the padding.
    "group relative z-10 rounded-composer",
    outlineClasses,
    "after:z-20 after:hidden group-has-data-[composer-banner-surface=attached]/composer-surface:after:block",
    "group-has-data-[composer-banner-surface=attached]/composer-surface:bg-(--chat-composer-glass-surface)/(--glass-opacity) group-has-data-[composer-banner-surface=attached]/composer-surface:backdrop-blur-(--glass-blur) group-has-data-[composer-banner-surface=attached]/composer-surface:backdrop-saturate-(--glass-saturation)",
    "not-supports-[((backdrop-filter:blur(1px))_or_(-webkit-backdrop-filter:blur(1px)))]:group-has-data-[composer-banner-surface=attached]/composer-surface:bg-(--chat-composer-glass-surface)",
    "group-has-data-[composer-banner-surface=attached]/composer-surface:**:data-[chat-composer-mobile-collapsed=true]:min-h-[calc(1rem+1px)]",
    className,
  );
}

/** Matches the composer's CSS glass (`--glass-blur`): text behind the card must not read through it. */
const MAIN_SURFACE_BLUR = 12;
/** How long after the last scroll the glass stops repainting every frame. */
const SCROLL_SETTLE_MS = 150;
/** A list this close to its end shows only the room it keeps clear for the composer. */
const LIST_END_SLACK = 4;
/** What may scroll behind the composer: its own conversation, not a page or popup laid over it. */
const BEHIND_SCOPE = "[data-chat-canvas]";

/**
 * The composer's glass is resident, so it is read once and kept; while a list scrolls behind
 * `ref`, away from its end, it should repaint every frame (`live`) so what passes under it keeps
 * up, and settle again once the scroll stops.
 */
function useLiveWhileScrolledBehind(ref: RefObject<HTMLElement | null>) {
  const [live, setLive] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to scroll events behind the element to drive its glass
  useEffect(() => {
    const host = ref.current;
    const scope = host?.closest(BEHIND_SCOPE);
    if (!host || !scope) return;
    let timer = 0;
    const away = new WeakSet<Element>();
    const onScroll = (event: Event) => {
      const box = event.target;
      if (!(box instanceof Element) || !scope.contains(box) || box.contains(host)) return;
      if (host.contains(box) || host.closest("[inert]")) return;
      const a = box.getBoundingClientRect();
      const b = host.getBoundingClientRect();
      if (!(a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom)) return;
      // The scroll that lands on the end still repaints: static glass re-reads at most every 120 ms
      // and would keep what was behind it a moment ago. Scrolls that stay at the end do not.
      const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight <= LIST_END_SLACK;
      if (atEnd && !away.has(box)) return;
      if (atEnd) away.delete(box);
      else away.add(box);
      setLive(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setLive(false), SCROLL_SETTLE_MS);
    };
    addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      removeEventListener("scroll", onScroll, { capture: true });
      window.clearTimeout(timer);
    };
  }, [ref]);
  return live;
}

/** The composer's card, of liquid glass. */
function MainSurface({
  ref,
  className,
  ...props
}: Omit<ComponentProps<"div">, "ref"> & { ref: RefObject<HTMLDivElement | null> }) {
  const live = useLiveWhileScrolledBehind(ref);
  return (
    <GlassCard
      {...props}
      data-composer-card=""
      ref={ref}
      live={live}
      blur={MAIN_SURFACE_BLUR}
      className={composerMainSurfaceClassName(className)}
    />
  );
}

/**
 * Inside the context row: whether its glass controls repaint every frame (while the chat scrolls
 * behind the row). `null` outside it, where the same controls are not glass.
 */
export const ContextStripGlassLive = createContext<boolean | null>(null);

/**
 * A row under the card (environment, worktree, branch) with no surface of its own: its controls
 * are glass capsules (ComposerControl), and its plain labels get a frosted capsule each so they
 * stay readable over the chat scrolling behind, without the rim that would make them look pressable.
 */
function ContextStrip({ className, children, ...props }: ComponentProps<"div">) {
  const stripRef = useRef<HTMLDivElement>(null);
  const live = useLiveWhileScrolledBehind(stripRef);
  const own = {
    "data-slot": "composer-context-strip",
    className: cn(
      "group/composer-context relative flex w-full items-center gap-2 overflow-x-clip px-2 pt-2 pb-2 text-muted-foreground group-has-data-[composer-banner-surface=attached]/composer-surface:pb-0",
      "[&_[data-composer-context-control]:not([data-glass-host],[data-slot=separator])]:rounded-full [&_[data-composer-context-control]:not([data-glass-host],[data-slot=separator])]:bg-(--background)/(--glass-opacity) [&_[data-composer-context-control]:not([data-glass-host],[data-slot=separator])]:backdrop-blur-(--glass-blur) [&_[data-composer-context-control]:not([data-glass-host],[data-slot=separator])]:backdrop-saturate-(--glass-saturation)",
      className,
    ),
  };
  return useRender({
    defaultTagName: "div",
    ref: stripRef,
    props: mergeProps<"div">(own, props, {
      children: <ContextStripGlassLive value={live}>{children}</ContextStripGlassLive>,
    }),
  });
}

export const ComposerSurface = { Shell, Host, MainSurface, ContextStrip };
