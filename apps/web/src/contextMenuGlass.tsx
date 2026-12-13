import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

import { GlassCard } from "./components/liquid-glass/glass-card";

/**
 * The fallback context menu is plain DOM, so its liquid glass card mounts in a React root of its
 * own: a live GlassCard in `menu`, the same surface as every menu, for the menu's rows to go in.
 */
export function mountContextMenuGlass(menu: HTMLElement): {
  card: HTMLElement;
  unmount: () => void;
} {
  const root = createRoot(menu);
  let card: HTMLDivElement | null = null;
  flushSync(() => {
    root.render(
      <GlassCard
        live
        ref={(node) => {
          card = node;
        }}
        className="rounded-glass-menu text-popover-foreground sm:rounded-glass-popup"
      />,
    );
  });
  return { card: card ?? menu, unmount: () => root.unmount() };
}
