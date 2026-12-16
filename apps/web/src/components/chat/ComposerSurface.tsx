import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { createContext, useEffect, useRef, type ComponentProps, type RefObject } from "react";

import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";
import { useLiveWhileScrolledBehind } from "../../hooks/useLiveWhileScrolledBehind";
import { GlassCard } from "../liquid-glass/glass-card";
import { followGlass } from "../liquid-glass/glass-layer";
import { useComposerGlassSetting } from "../../liquidGlassSettings";

function Shell({
  contextRow = false,
  className,
  ...props
}: ComponentProps<"div"> & { contextRow?: boolean }) {
  const shellRef = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- glass the card pushes as it grows (attached banners) moves without resizing, so nothing else tells its static glass
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    return observeResize(shell, () => {
      if (shell.closest("[data-panel-sliding]")) return;
      followGlass(shell);
    });
  }, []);
  return (
    <div
      ref={shellRef}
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
    "group relative z-10 rounded-composer",
    outlineClasses,
    "after:z-20 after:hidden group-has-data-[composer-banner-surface=attached]/composer-surface:after:block",
    "group-has-data-[composer-banner-surface=attached]/composer-surface:bg-(--chat-composer-glass-surface)/(--glass-opacity) group-has-data-[composer-banner-surface=attached]/composer-surface:backdrop-blur-(--glass-blur) group-has-data-[composer-banner-surface=attached]/composer-surface:backdrop-saturate-(--glass-saturation)",
    "not-supports-[((backdrop-filter:blur(1px))_or_(-webkit-backdrop-filter:blur(1px)))]:group-has-data-[composer-banner-surface=attached]/composer-surface:bg-(--chat-composer-glass-surface)",
    "group-has-data-[composer-banner-surface=attached]/composer-surface:**:data-[chat-composer-mobile-collapsed=true]:min-h-[calc(1rem+1px)]",
    className,
  );
}

const frostedClasses = [
  "p-px shadow-lift after:block",
  "bg-(--chat-composer-glass-surface)/(--glass-opacity) backdrop-blur-(--glass-blur) backdrop-saturate-(--glass-saturation)",
  "not-supports-[((backdrop-filter:blur(1px))_or_(-webkit-backdrop-filter:blur(1px)))]:bg-(--chat-composer-glass-surface)",
];

/**
 * The composer's card: liquid glass, or frosted CSS. One element either way, so the editor keeps
 * its undo history and pending sends. The frost is the card's own, not the shell's pane: glass
 * controls on it see the page through dom-snapshot, which paints no ::before.
 */
function MainSurface({
  ref,
  className,
  ...props
}: Omit<ComponentProps<"div">, "ref"> & { ref: RefObject<HTMLDivElement | null> }) {
  const [glass] = useComposerGlassSetting();
  const live = useLiveWhileScrolledBehind(ref);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- marks a capsule the way GlassLayer does for glass, from the card's measured size
  useEffect(() => {
    const card = ref.current;
    if (glass || !card) return;
    return observeResize(card, () => {
      const radius = parseFloat(getComputedStyle(card).borderTopLeftRadius) || 0;
      card.toggleAttribute(
        "data-glass-pill",
        radius >= Math.min(card.offsetWidth, card.offsetHeight) / 2 - 0.5,
      );
    });
  }, [glass, ref]);
  return (
    <GlassCard
      {...props}
      data-composer-card={glass ? "" : "frosted"}
      ref={ref}
      off={!glass}
      live={live}
      className={composerMainSurfaceClassName(cn(!glass && frostedClasses, className))}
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
