import { Autocomplete as AutocompletePrimitive } from "@base-ui/react/autocomplete";
import { Dialog as CommandDialogPrimitive } from "@base-ui/react/dialog";
import { useGT } from "gt-react";
import { SearchIcon } from "lucide-react";
import { createContext, use, useEffect, useLayoutEffect, useRef } from "react";
import type * as React from "react";
import { cn } from "~/lib/utils";
import { useNativeTitlebarHeight } from "~/lib/windowControlsOverlay";
import {
  Autocomplete,
  AutocompleteCollection,
  AutocompleteGroup,
  AutocompleteGroupLabel,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
  AutocompleteListHeading,
  AutocompleteListVirtualized,
} from "~/components/ui/autocomplete";
import {
  DIALOG_POPUP_BASE_CLASS,
  DIALOG_POPUP_LAYOUT_CLASS,
  DIALOG_SURFACE_CLASS,
} from "~/components/ui/dialog-styles";
import { GlassCard } from "~/components/liquid-glass/glass-card";
import { GlassInput } from "~/components/liquid-glass/glass-input";
import { Button } from "~/components/ui/button";
import { closeOpenPopups } from "~/components/ui/open-popups";
import { Kbd, KbdGroup } from "./kbd";
import { usePortalContainer } from "./portal-container";

const CommandDialog = CommandDialogPrimitive.Root;

// Inside the palette's glass card the search field is liquid glass too.
const CommandGlassContext = createContext(false);

function CommandDialogPortal(props: CommandDialogPrimitive.Portal.Props) {
  return <CommandDialogPrimitive.Portal container={usePortalContainer()} {...props} />;
}

function CommandDialogTrigger(props: CommandDialogPrimitive.Trigger.Props) {
  return <CommandDialogPrimitive.Trigger data-slot="command-dialog-trigger" {...props} />;
}

function CommandDialogBackdrop({ className, ...props }: CommandDialogPrimitive.Backdrop.Props) {
  return (
    // Clear: the palette is liquid glass and shows the page behind it. The backdrop stays so a
    // press outside still closes the palette instead of reaching what is under it.
    <CommandDialogPrimitive.Backdrop
      className={cn("fixed inset-0 z-50 data-ending-style:pointer-events-none", className)}
      data-slot="command-dialog-backdrop"
      {...props}
    />
  );
}

const COMMAND_POPUP_CLASS = "pointer-events-auto max-h-105 max-w-xl text-foreground";

const COMMAND_VIEWPORT_CLASS =
  "pointer-events-none fixed inset-0 z-50 flex flex-col items-center px-4 [-webkit-app-region:no-drag] pt-[max(--spacing(4),4vh,calc(var(--command-titlebar-height)+--spacing(2)))] pb-[max(--spacing(4),4vh)] sm:pt-[max(min(25vh,calc(90vh-26.25rem)),10vh,calc(var(--command-titlebar-height)+--spacing(2)))] sm:pb-[10vh]";

// Short desktop windows would put the search field under the native window controls.
function useCommandViewportStyle() {
  const nativeTitlebarHeight = useNativeTitlebarHeight();
  return { "--command-titlebar-height": `${nativeTitlebarHeight}px` } as React.CSSProperties;
}

function CommandDialogViewport({ className, ...props }: CommandDialogPrimitive.Viewport.Props) {
  const viewportStyle = useCommandViewportStyle();
  return (
    <CommandDialogPrimitive.Viewport
      className={cn(COMMAND_VIEWPORT_CLASS, className)}
      data-slot="command-dialog-viewport"
      style={viewportStyle}
      {...props}
    />
  );
}

const POPUP =
  '[data-open]:is([data-slot="menu-popup"],[data-slot="select-popup"],[data-slot="popover-popup"],[data-slot="combobox-popup"])';
const canFocus = (el: HTMLElement | null): el is HTMLElement =>
  !!(el && el !== document.body && !el.closest(":disabled,[inert]")) &&
  el.checkVisibility({ visibilityProperty: true });
// Rendered inside the portal, so it mounts each time the palette opens.
function CloseOpenPopups({ triggerRef }: { triggerRef: React.RefObject<HTMLElement | null> }) {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- capture the open popup trigger before focus moves or popups close
  useLayoutEffect(() => {
    const byId = (el: Element) => document.getElementById(el.getAttribute("aria-controls") ?? "");
    const open = [...document.querySelectorAll<HTMLElement>("[data-popup-open][aria-controls]")];
    triggerRef.current = open.find((el) => !el.closest(POPUP) && byId(el)?.closest(POPUP)) ?? null;
  }, [triggerRef]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- popups opened before the palette would stay drawn above it
  useEffect(closeOpenPopups, []);
  return null;
}

function CommandDialogPopup({
  className,
  children,
  finalFocus,
  onBackdropPointerDown,
  ...props
}: CommandDialogPrimitive.Popup.Props & {
  onBackdropPointerDown?: React.PointerEventHandler<HTMLDivElement>;
}) {
  const popupRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  // A popup open under the palette had focus, and that element is hidden once the popup closes,
  // so fall back to the popup's trigger.
  const resolveFinalFocus: CommandDialogPrimitive.Popup.Props["finalFocus"] = (closeType) => {
    const next = typeof finalFocus === "function" ? finalFocus(closeType) : (finalFocus ?? true);
    if (next === false || next === undefined) return false;
    // A function makes the return explicit, which drops Base UI's check that focus has not
    // already moved elsewhere; keep that check for the default.
    const active = document.activeElement;
    if (
      next === true &&
      typeof finalFocus !== "function" &&
      active &&
      active !== document.body &&
      !popupRef.current?.contains(active)
    )
      return false;
    const target = next === true || next === null ? null : "current" in next ? next.current : next;
    if (canFocus(target)) return target;
    const trigger = triggerRef.current;
    return canFocus(trigger) ? trigger : (target ?? true);
  };
  return (
    <CommandDialogPortal>
      <CloseOpenPopups triggerRef={triggerRef} />
      <CommandDialogBackdrop onPointerDown={onBackdropPointerDown} />
      <CommandDialogViewport>
        <CommandDialogPrimitive.Popup
          // The first tabbable can be an input addon, such as a submenu's Back button.
          // Skip disabled inputs and Autocomplete's hidden sync input so Base UI focuses the popup.
          initialFocus={() =>
            popupRef.current?.querySelector<HTMLInputElement>(
              'input:not(:disabled):not([aria-hidden="true"])',
            ) ?? true
          }
          finalFocus={resolveFinalFocus}
          ref={popupRef}
          className={cn(
            DIALOG_POPUP_BASE_CLASS,
            // The corner looks like a circle round the 40px search field (a fixed 20px half height,
            // the 1px frame and the 0.25rem padding), so it stays concentric at any interface size.
            "pointer-events-auto max-h-105 max-w-xl rounded-[calc((21px+0.25rem)*var(--eq-k))] text-foreground data-ending-style:pointer-events-none",
            className,
          )}
          // A liquid glass card in place of the dialog's fill, border and shadow. `live`: what
          // streams or scrolls behind the open palette shows through it at once.
          render={<GlassCard live />}
          data-slot="command-dialog-popup"
          {...props}
        >
          {/* The content is clipped here, not on the popup: the glass and its shadow reach past it. */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[inherit]">
            <CommandGlassContext value>{children}</CommandGlassContext>
          </div>
        </CommandDialogPrimitive.Popup>
      </CommandDialogViewport>
    </CommandDialogPortal>
  );
}

/** The palette's surface and placement without its dialog: no backdrop, and it takes no focus. */
function CommandOverlayPopup({ className, ...props }: React.ComponentProps<"div">) {
  const viewportStyle = useCommandViewportStyle();
  return (
    <div className={COMMAND_VIEWPORT_CLASS} style={viewportStyle}>
      <div
        className={cn(
          DIALOG_SURFACE_CLASS,
          DIALOG_POPUP_LAYOUT_CLASS,
          COMMAND_POPUP_CLASS,
          "overflow-hidden",
          className,
        )}
        data-slot="command-overlay-popup"
        {...props}
      />
    </div>
  );
}

function Command({
  autoHighlight = "always",
  keepHighlight = true,
  ...props
}: React.ComponentProps<typeof Autocomplete>) {
  return (
    <Autocomplete
      autoHighlight={autoHighlight}
      inline
      keepHighlight={keepHighlight}
      open
      {...props}
    />
  );
}

function CommandInput({
  className,
  placeholder,
  ...props
}: React.ComponentProps<typeof AutocompleteInput>) {
  const gt = useGT();
  const { startAddon, size: _size, showTrigger: _trigger, showClear, ...rest } = props;
  return (
    // With the card's 1px frame the 40px field sits 5px in, concentric with the corners. Its
    // focus ring is drawn inside it, where it doesn't fill those 5px.
    <div className="px-1 pt-1 pb-1">
      <AutocompletePrimitive.Input
        autoFocus
        className={className}
        placeholder={placeholder}
        data-slot="autocomplete-input"
        render={
          <GlassInput
            size="md"
            className="w-full -outline-offset-2!"
            start={startAddon ?? <SearchIcon />}
            clearable={showClear ?? false}
            clearLabel={gt`Clear search`}
          />
        }
        {...rest}
      />
    </div>
  );
}

function CommandList({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof AutocompleteList> & {
  /** `menu`: capsule rows 4px inside a menu's card, concentric with its corner, as in a Menu. */
  variant?: "default" | "menu";
}) {
  return (
    <AutocompleteList
      className={cn(
        variant === "menu"
          ? "not-empty:scroll-py-1 not-empty:p-1"
          : "not-empty:scroll-py-2 not-empty:p-2",
        className,
      )}
      data-slot="command-list"
      {...props}
    />
  );
}

function CommandListVirtualized({
  className,
  ...props
}: React.ComponentProps<typeof AutocompleteListVirtualized>) {
  return (
    <AutocompleteListVirtualized
      className={cn("flex max-h-[inherit] min-h-0 flex-col", className)}
      data-slot="command-list"
      {...props}
    />
  );
}

function CommandListHeading({
  className,
  ...props
}: React.ComponentProps<typeof AutocompleteListHeading>) {
  return (
    <AutocompleteListHeading className={className} data-slot="command-group-label" {...props} />
  );
}

function CommandPanel({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "relative min-h-0 overflow-hidden rounded-t-xl not-has-[+[data-slot=command-footer]]:rounded-b-2xl bg-transparent **:data-[slot=scroll-area-scrollbar]:mt-2 [touch-action:pan-y]",
        className,
      )}
      {...props}
    />
  );
}

function CommandGroup({ className, ...props }: React.ComponentProps<typeof AutocompleteGroup>) {
  return <AutocompleteGroup className={className} data-slot="command-group" {...props} />;
}

function CommandGroupLabel({
  className,
  ...props
}: React.ComponentProps<typeof AutocompleteGroupLabel>) {
  return (
    <AutocompleteGroupLabel className={className} data-slot="command-group-label" {...props} />
  );
}

function CommandCollection({ ...props }: React.ComponentProps<typeof AutocompleteCollection>) {
  return <AutocompleteCollection data-slot="command-collection" {...props} />;
}

// Pass active to override primitive hover/keyboard highlights when the palette tracks its own row.
function CommandItem({
  className,
  active,
  variant = "default",
  ...props
}: React.ComponentProps<typeof AutocompleteItem> & {
  active?: boolean;
  /** `menu`: a capsule, in a CommandList of the `menu` variant. */
  variant?: "default" | "menu";
}) {
  const glass = use(CommandGlassContext);
  return (
    <AutocompleteItem
      className={cn(
        // Rows sit between the search field and the footer, never in the card's corners, so they
        // needn't be concentric with it: on glass, the plain rows' 8px look in continuous corners.
        variant === "menu" ? "rounded-full" : glass ? "rounded-[calc(8*var(--eq))]" : "rounded-lg",
        "py-1.5 data-selected:bg-(--contrast-command-selected) data-highlighted:bg-(--contrast-command-highlight) data-highlighted:text-foreground [&[data-highlighted][data-selected]]:bg-(--contrast-command-highlight) [&[data-highlighted][data-selected]]:text-foreground",
        active &&
          "forced-colors:bg-[Highlight]! forced-colors:text-[HighlightText]! forced-colors:forced-color-adjust-none forced-colors:[&_*]:text-[HighlightText]! forced-colors:[&_[data-slot=kbd]]:bg-transparent!",
        active !== undefined &&
          "cursor-pointer hover:bg-transparent hover:text-inherit data-highlighted:bg-transparent data-highlighted:text-inherit data-selected:bg-transparent data-selected:text-inherit [&[data-highlighted][data-selected]]:bg-transparent [&[data-highlighted][data-selected]]:text-inherit",
        active && "bg-accent! text-accent-foreground! dark:not-forced-colors:bg-foreground/8!",
        className,
      )}
      data-active={active || undefined}
      data-slot="command-item"
      {...props}
    />
  );
}

function CommandShortcut({ className, children, ...props }: React.ComponentProps<"kbd">) {
  // "Ctrl+Shift+N" and "⌘⇧N" become one key each; a trailing "+" is the plus key itself.
  const keys = typeof children === "string" ? children.split(/\+(?!$)|(?<=[⌃⌥⇧⌘])/) : null;
  return (
    <KbdGroup className={cn("ms-auto", className)} data-slot="command-shortcut" {...props}>
      {keys
        ? keys.map((key, index) => <Kbd key={index === keys.length - 1 ? "key" : key}>{key}</Kbd>)
        : children}
    </KbdGroup>
  );
}

function CommandFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-between gap-2 rounded-b-[calc((20px+0.25rem)*var(--eq-k))] border-t border-foreground/[0.07] bg-foreground/[0.025] px-[var(--command-content-inset)] py-2.5 font-medium text-sm text-muted-foreground [&_[data-slot=kbd-group]]:font-sans [&_[data-slot=kbd]]:bg-foreground/[0.08] [&_[data-slot=kbd]]:text-foreground [&_[data-slot=kbd]]:ring-0",
        className,
      )}
      data-slot="command-footer"
      {...props}
    />
  );
}

function CommandFooterAction({
  className,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "size" | "variant">) {
  return (
    <Button
      {...props}
      variant="ghost-muted"
      size="xs"
      className={cn("h-auto px-2 text-xs hover:bg-transparent", className)}
    />
  );
}

export {
  Command,
  CommandCollection,
  CommandDialog,
  CommandDialogPopup,
  CommandDialogTrigger,
  CommandFooter,
  CommandFooterAction,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandListHeading,
  CommandListVirtualized,
  CommandOverlayPopup,
  CommandPanel,
  CommandShortcut,
};
