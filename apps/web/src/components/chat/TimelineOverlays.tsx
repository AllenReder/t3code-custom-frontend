import { T } from "gt-react";
import { ChevronDownIcon, PaperclipIcon } from "lucide-react";
import { useRef } from "react";

import { GlassButton } from "../liquid-glass/glass-button";
import { GLASS_FIELD_FROST } from "../../liquidGlassTheme";
import { useLiveWhileScrolledBehind } from "../../hooks/useLiveWhileScrolledBehind";

export function WorkspaceFileDropOverlay() {
  return (
    <div
      className="pointer-events-none absolute inset-2 z-40 flex items-center justify-center rounded-2xl border-2 border-dashed border-primary/60 bg-primary/[0.035]"
      data-chat-workspace-drop-overlay="true"
    >
      <div
        role="status"
        className="flex items-center gap-2 rounded-full border border-primary/25 bg-background/95 px-4 py-2.5 text-sm font-medium text-foreground shadow-lg"
      >
        <PaperclipIcon className="size-4 text-primary" aria-hidden="true" />
        <T>Drop files to attach</T>
      </div>
    </div>
  );
}

/**
 * Sits `bottom` pixels up, clear of the composer and its attached banners. The summary names
 * what waits at the end of the timeline, which is out of view while it shows.
 */
export function ScrollToEndButton(props: {
  readonly bottom: number;
  readonly summary: string | null;
  readonly onScrollToEnd: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  // The timeline scrolls behind it, as behind the composer.
  const live = useLiveWhileScrolledBehind(ref);
  return (
    <div
      className="chat-scroll-to-bottom pointer-events-none absolute z-30 flex justify-center py-1.5"
      style={{ bottom: props.bottom }}
    >
      <GlassButton
        ref={ref}
        live={live}
        // Frosted as a field is, so the reply passing under it never reads through its label.
        blur={GLASS_FIELD_FROST.blur}
        data-scroll-to-end="true"
        onPointerDown={(event) => event.preventDefault()}
        onClick={props.onScrollToEnd}
        className="pointer-events-auto font-medium"
        size="sm"
        icon={<ChevronDownIcon />}
        iconPosition="start"
      >
        <T>Scroll to end</T>
        {props.summary === null ? null : (
          <span className="opacity-60">
            <span aria-hidden>· </span>
            {props.summary}
          </span>
        )}
      </GlassButton>
    </div>
  );
}
