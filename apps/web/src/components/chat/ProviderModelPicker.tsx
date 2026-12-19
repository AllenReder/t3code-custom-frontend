import {
  ANTIGRAVITY_DEFAULT_MODEL,
  type ProviderInstanceId,
  type EnvironmentId,
  type ProviderDriverKind,
  type ResolvedKeybindingsConfig,
} from "@t3tools/contracts";
import { RegistryContext } from "@effect/atom-react";
import { T, useGT, plural, part } from "gt-react";
import { ChevronUpIcon } from "lucide-react";
import {
  memo,
  type ReactNode,
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { Badge } from "../ui/badge";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { isElementOfAnyWindow, useOwnerWindow } from "~/lib/ownerWindow";
import { cn } from "~/lib/utils";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { ModelPickerContent, resolveModelPickerSelectedModel } from "./ModelPickerContent";
import { retainedModelWhileProviderLocked } from "./ProviderModelPicker.logic";
import { ChatGptSharingControl } from "./ChatGptSharingControl";
import { ProviderInstanceIcon } from "./ProviderInstanceIcon";
import { modelPickerModelKey } from "./modelPickerKeys";
import { ModelEsque, getDisplayModelName, getTriggerDisplayModelName } from "./providerIconUtils";
import {
  resolveProviderInstanceInitials,
  shouldShowInstanceBadge,
  type ProviderInstanceEntry,
} from "../../providerInstances";
import { ComposerControl, type ComposerControlSize } from "./ComposerControl";
import { takeOpenTarget, useComposerMenuProps } from "./composerEventScope";
import { shortcutLabelForCommand } from "../../keybindings";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { GlassButtonGroup } from "../liquid-glass/glass-button-group";
import { GlassPopupContext, GlassPopupText, useGlassPopup } from "../liquid-glass/glass-popup";

/** Holds the page still behind the open picker; its lifetime is the popup element's. */
function lockBackgroundScroll(popup: HTMLElement | null) {
  if (!popup) return;
  const ownerDocument = popup.ownerDocument;
  const ownerWindow = ownerDocument.defaultView ?? window;
  const { documentElement, body } = ownerDocument;
  const previousDocumentOverscrollBehavior = documentElement.style.overscrollBehavior;
  const previousBodyOverflow = body.style.overflow;
  const previousBodyPaddingRight = body.style.paddingRight;
  const scrollbarWidth = ownerWindow.innerWidth - documentElement.clientWidth;

  documentElement.style.overscrollBehavior = "contain";
  body.style.overflow = "hidden";
  if (scrollbarWidth > 0) {
    body.style.paddingRight = `${scrollbarWidth}px`;
  }

  const shouldAllowOverlayScroll = (target: EventTarget | null) => {
    return (
      isElementOfAnyWindow(target) &&
      target.closest(
        "[data-model-picker-content], [data-model-picker-effort], [data-model-picker-option-menu]",
      )
    );
  };
  const preventBackgroundWheel = (event: WheelEvent) => {
    if (shouldAllowOverlayScroll(event.target)) {
      return;
    }
    event.preventDefault();
  };
  const preventBackgroundTouchMove = (event: TouchEvent) => {
    if (shouldAllowOverlayScroll(event.target)) {
      return;
    }
    event.preventDefault();
  };

  ownerDocument.addEventListener("wheel", preventBackgroundWheel, {
    capture: true,
    passive: false,
  });
  ownerDocument.addEventListener("touchmove", preventBackgroundTouchMove, {
    capture: true,
    passive: false,
  });

  return () => {
    ownerDocument.removeEventListener("wheel", preventBackgroundWheel, { capture: true });
    ownerDocument.removeEventListener("touchmove", preventBackgroundTouchMove, { capture: true });
    documentElement.style.overscrollBehavior = previousDocumentOverscrollBehavior;
    body.style.overflow = previousBodyOverflow;
    body.style.paddingRight = previousBodyPaddingRight;
  };
}

type MorphPart = { part: string; rect: DOMRect; clone: HTMLElement };
/** Snapshots of one view's model logo and name, and the selector of where they land next. */
type Morph = { parts: MorphPart[]; into: string };

/** Snapshots a model's logo and name before the view switch removes them. */
function captureMorphParts(scope: Element | null | undefined): MorphPart[] {
  if (!scope) return [];
  return Array.from(scope.querySelectorAll<HTMLElement>("[data-model-morph]"), (source) => {
    const clone = source.cloneNode(true) as HTMLElement;
    const style = getComputedStyle(source);
    // The clone leaves the popup, so it keeps the look it inherited there.
    clone.style.font = style.font;
    clone.style.color = style.color;
    return { part: source.dataset.modelMorph ?? "", rect: source.getBoundingClientRect(), clone };
  });
}

/**
 * Flies the snapshots onto the same logo and name in the new view while those slide in along the
 * same path, so the model reads as one object moving between the card's header and its row.
 * The virtualized list renders its rows a frame or two after the switch, so the snapshots hold
 * their place until the targets show up and then join the transition midway.
 */
function morphInto(
  { parts, into }: Morph,
  frame: HTMLElement,
  timing: KeyframeAnimationOptions,
): () => void {
  const view = frame.ownerDocument.defaultView ?? window;
  const startedAt = performance.now();
  const duration = typeof timing.duration === "number" ? timing.duration : 280;
  for (const { rect, clone } of parts) {
    // Fixed to the page, above the popup: the list's scroller would clip a row still on its way.
    Object.assign(clone.style, {
      position: "fixed",
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      margin: "0",
      pointerEvents: "none",
      zIndex: "2147483647",
    });
    clone.setAttribute("aria-hidden", "true");
    // Glass under its flight (the list's search field) would keep it in its picture of the page.
    clone.setAttribute("data-glass-skip", "");
    frame.ownerDocument.body.append(clone);
  }
  const slides: Animation[] = [];
  const riders: HTMLElement[] = [];
  let stopped = false;
  let rafId = 0;
  const unride = (target: HTMLElement) => () => target.style.removeProperty("translate");
  const stop = () => {
    stopped = true;
    view.cancelAnimationFrame(rafId);
    for (const slide of slides) slide.cancel();
    for (const target of riders) unride(target)();
    for (const { clone } of parts) clone.remove();
  };
  const remove = (clone: HTMLElement) => () => clone.remove();
  let framesLeft = 6;
  const land = () => {
    if (stopped) return;
    const elapsed = performance.now() - startedAt;
    const targets = parts.map(({ part }) =>
      frame.querySelector<HTMLElement>(`${into} [data-model-morph="${part}"]`),
    );
    if (targets.includes(null) && elapsed < duration && framesLeft-- > 0) {
      rafId = view.requestAnimationFrame(land);
      return;
    }
    const rider = frame.querySelector<HTMLElement>("[data-glass-resize-ride]");
    const shift =
      Number.parseFloat(rider?.style.getPropertyValue("--glass-resize-ride-y") ?? "") || 0;
    parts.forEach(({ rect, clone }, index) => {
      const target = targets[index];
      if (!target || elapsed >= duration) {
        // The model has no row in this tab, so the snapshot fades where it stands.
        clone
          .animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120 })
          .finished.then(remove(clone), remove(clone));
        return;
      }
      const to = target.getBoundingClientRect();
      const dx = to.left - rect.left;
      const dy = to.top - shift - rect.top;
      // The list rides the growing glass on a spring of its own; cancelling that ride keeps the
      // target on the snapshot's path instead of drifting over the rows above its own.
      target.style.translate = "0 calc(-1 * var(--glass-resize-ride-y, 0px))";
      riders.push(target);
      const slide = target.animate(
        [{ transform: `translate(${-dx}px, ${-dy}px)` }, { transform: "translate(0, 0)" }],
        timing,
      );
      slide.finished.then(unride(target), unride(target));
      const flight = clone.animate(
        // Crossfades into the target's own text, which differs in weight, once it is revealed.
        [
          { transform: "translate(0, 0)", opacity: 1 },
          { opacity: 1, offset: 0.5 },
          { transform: `translate(${dx}px, ${dy}px)`, opacity: 0 },
        ],
        timing,
      );
      slide.currentTime = flight.currentTime = elapsed;
      slides.push(slide);
      flight.finished.then(remove(clone), remove(clone));
    });
  };
  land();
  return stop;
}

export const ProviderModelPicker = memo(function ProviderModelPicker(props: {
  environmentId: EnvironmentId | null;
  workspaceCwd?: string | null;
  activeInstanceId: ProviderInstanceId;
  model: string;
  selectedModels?: ReadonlyArray<{ instanceId: ProviderInstanceId; model: string }>;
  onToggleModel?: (instanceId: ProviderInstanceId, model: string) => void;
  lockedProvider: ProviderDriverKind | null;
  lockedContinuationGroupKey?: string | null;
  instanceEntries: ReadonlyArray<ProviderInstanceEntry>;
  keybindings?: ResolvedKeybindingsConfig;
  modelOptionsByInstance: ReadonlyMap<ProviderInstanceId, ReadonlyArray<ModelEsque>>;
  activeProviderIconClassName?: string;
  instanceIndicatorBackground?: string;
  size?: ComposerControlSize;
  compact?: boolean;
  isComposerOwned?: boolean;
  disabled?: boolean;
  terminalOpen?: boolean;
  open?: boolean;
  popupAlign?: "start" | "center" | "end";
  triggerClassName?: string;
  triggerLabel?: string;
  triggerAriaLabel?: string;
  onOpenChange?: (open: boolean) => void;
  onOpenProviderSetup?: (instanceId: ProviderInstanceId) => void;
  /** Shows a + under the provider rail; the picker closes before this runs. */
  onAddProvider?: () => void;
  getModelDisabledReason?: (instanceId: ProviderInstanceId, model: string) => string | null;
  onInstanceModelChange: (instanceId: ProviderInstanceId, model: string) => void;
  /** Shown after the model name inside the same trigger, such as the effort level. */
  triggerSuffix?: ReactNode;
  /** Names the suffix for the tooltip and screen readers. */
  triggerDetail?: string | null;
  /** Composer shortcuts this trigger answers besides the picker's own. */
  triggerShortcuts?: string;
  /**
   * Docks an effort band under the list and a footer under both. The popup then stays open
   * until Escape or an outside press, and picking a model moves focus to its levels.
   */
  effortColumn?: ReactNode;
  footer?: ReactNode;
}) {
  const ownerWindow = useOwnerWindow();
  const composerFloatingLayerProps = useComposerMenuProps();
  const [uncontrolledIsMenuOpen, setUncontrolledIsMenuOpen] = useState(false);
  const isMenuOpen = props.open ?? uncontrolledIsMenuOpen;
  const registry = useContext(RegistryContext);
  const refreshProviders = useAtomCommand(serverEnvironment.refreshProviders, {
    reportFailure: false,
  });
  const refreshModelCatalog = useEffectEvent(() => {
    const environmentId = props.environmentId;
    if (environmentId === null) return;
    // An older server drops the field and probes every provider.
    const config = registry.get(serverEnvironment.configValueAtom(environmentId));
    if (config?.environment.capabilities.modelCatalogRefresh !== true) return;
    void refreshProviders({ environmentId, input: { modelCatalogOnly: true } });
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- asks the server for newly released models on every open; a parent, a keybinding or the palette can open the picker, so no one handler sees them all
  useEffect(() => {
    if (isMenuOpen) refreshModelCatalog();
  }, [isMenuOpen]);
  const gt = useGT();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  // Touch opens on the popup itself so the on-screen keyboard stays down until the search is tapped.
  const isCoarsePointer = useMediaQuery({ pointer: "coarse" });
  const size = props.size ?? "sm";
  const docked = props.effortColumn !== undefined;
  // A click opens on the effort levels under a row naming the model; that row grows the popup
  // into the model list, and a pick shrinks it back. The toggle shortcut still opens the list.
  const [effortFirst, setEffortFirst] = useState(false);
  const [showModels, setShowModels] = useState(false);
  const compact = docked && effortFirst && !showModels;
  // Docked in the composer, the trigger is liquid glass that becomes the popup over it.
  const glass = useGlassPopup({ opening: "morph", live: true, clear: true });
  const glassAnchorRef = useRef<HTMLSpanElement>(null);
  // An effort shown as a word resizes the trigger under the open card, and Floating UI would
  // recenter the card on it. Base UI resolves this once per opening, so the card keeps its x until
  // it closes (a new window width aside); the glass still flies home to the trigger as it is then.
  const heldGlassAnchor = () => {
    const anchor = glassAnchorRef.current;
    if (!anchor) return null;
    let held: { left: number; width: number; viewport: number } | null = null;
    return {
      contextElement: anchor,
      getBoundingClientRect: () => {
        const live = anchor.getBoundingClientRect();
        if (held?.viewport !== ownerWindow.innerWidth) {
          held = { left: live.left, width: live.width, viewport: ownerWindow.innerWidth };
        }
        return new DOMRect(held.left, live.top, held.width, live.height);
      },
    };
  };
  const popupAlign = props.popupAlign ?? "start";
  const modelRowRef = useRef<HTMLButtonElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const popupFrom = useRef<DOMRect | null>(null);
  const clipAnimationRef = useRef<Animation | null>(null);
  const morphFrom = useRef<Morph | null>(null);
  const stopMorph = useRef<(() => void) | null>(null);
  const resizeFrame = (update: () => void) => {
    popupFrom.current = popupRef.current?.getBoundingClientRect() ?? null;
    flushSync(update);
  };
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Measures the popup's new size before paint and hands the previous rect to the GPU glass morph without animating DOM height.
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const popup = popupRef.current;
    const from = popupFrom.current;
    const morph = morphFrom.current;
    popupFrom.current = null;
    morphFrom.current = null;
    if (!frame || !popup || !from) return;
    clipAnimationRef.current?.cancel();
    clipAnimationRef.current = null;
    for (const animation of frame.getAnimations()) animation.cancel();
    // A switch back mid-flight drops the old flight, whose targets the new view removes.
    stopMorph.current?.();
    stopMorph.current = null;
    // Base UI sizes the positioner only on open, so it gets the new size here and Floating UI
    // places the popup once, collisions included, before the glass morphs into it.
    // It repositions a frame later, so an end- or center-aligned positioner also moves its left
    // edge now to keep the popup's right edge or center still over the trigger.
    const positioner = popup.parentElement;
    if (positioner) {
      const grow = popup.offsetWidth - positioner.offsetWidth;
      const rise = popup.offsetHeight - positioner.offsetHeight;
      positioner.style.setProperty("--positioner-width", `${popup.offsetWidth}px`);
      positioner.style.setProperty("--positioner-height", `${popup.offsetHeight}px`);
      if (popupAlign !== "start" && positioner.style.left) {
        const shift = popupAlign === "end" ? grow : grow / 2;
        positioner.style.left = `${Number.parseFloat(positioner.style.left) - shift}px`;
      }
      // Placed above the trigger by `top` (not `bottom`) until Floating UI next runs.
      if (positioner.style.top) {
        positioner.style.top = `${Number.parseFloat(positioner.style.top) - rise}px`;
      }
    }
    if (ownerWindow.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const expanding = !compact;
    const timing = {
      duration: expanding ? 450 : 240,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    };
    const onGlass = glass.resizeFrom(from);
    const to = popup.getBoundingClientRect();
    if (!onGlass) {
      // Without WebGL glass, clip-path reveals the new size on the compositor with zero layout reflow.
      const topInset = Math.max(0, from.top - to.top);
      const rightInset = Math.max(0, to.right - from.right);
      const bottomInset = Math.max(0, to.bottom - from.bottom);
      const leftInset = Math.max(0, from.left - to.left);
      if (topInset > 0.5 || rightInset > 0.5 || bottomInset > 0.5 || leftInset > 0.5) {
        const radius = getComputedStyle(popup).borderTopLeftRadius || "24px";
        clipAnimationRef.current = popup.animate(
          [
            {
              clipPath: `inset(${topInset}px ${rightInset}px ${bottomInset}px ${leftInset}px round ${radius})`,
            },
            { clipPath: `inset(0px 0px 0px 0px round ${radius})` },
          ],
          timing,
        );
      }
    }
    frame
      .querySelector("[data-model-picker-top]")
      ?.animate([{ opacity: 0 }, { opacity: 1 }], { ...timing, duration: expanding ? 350 : 180 });
    if (morph) {
      stopMorph.current = morphInto(morph, frame, timing);
    }
  }, [
    compact,
    ownerWindow,
    popupAlign,
    glass,
    frameRef,
    popupFrom,
    clipAnimationRef,
    morphFrom,
    stopMorph,
    popupRef,
  ]);

  const activeEntry =
    props.instanceEntries.find((entry) => entry.instanceId === props.activeInstanceId) ?? null;

  const activeInstanceId = props.activeInstanceId;
  const selectedInstanceOptions = props.modelOptionsByInstance.get(activeInstanceId) ?? [];
  const selectedModel =
    resolveModelPickerSelectedModel({
      driverKind: activeEntry?.driverKind,
      model: props.model,
      options: selectedInstanceOptions,
    }) ??
    retainedModelWhileProviderLocked(activeEntry, props.model) ??
    (activeEntry?.driverKind === "opencode" || activeEntry?.driverKind === "antigravity"
      ? undefined
      : selectedInstanceOptions[0]);
  const triggerTitle = selectedModel
    ? getTriggerDisplayModelName(selectedModel, activeEntry?.driverKind)
    : props.model === ANTIGRAVITY_DEFAULT_MODEL
      ? gt`Choose model`
      : props.model || gt`Choose model`;
  const withUnavailable = (model: string, isUnavailable: boolean | undefined) =>
    isUnavailable ? gt`${{ model }} (Unavailable)` : model;
  const triggerLabel = selectedModel
    ? withUnavailable(getDisplayModelName(selectedModel), selectedModel.isUnavailable)
    : triggerTitle;
  const showInstanceBadge =
    activeEntry !== null && shouldShowInstanceBadge(activeEntry, props.instanceEntries);
  const instanceBadgeText =
    activeEntry !== null && showInstanceBadge
      ? resolveProviderInstanceInitials(activeEntry, props.instanceEntries)
      : undefined;

  const setIsMenuOpen = (open: boolean) => {
    props.onOpenChange?.(open);
    if (props.open === undefined) {
      setUncontrolledIsMenuOpen(open);
    }
  };

  /**
   * Focuses the reasoning slider (or a two-state reasoning switch). With `rows: "any"` it falls
   * back to the band's first enabled option. False when nothing took focus.
   */
  const findEffort = (rows: "levels" | "any") => {
    const column = popupRef.current?.querySelector("[data-model-picker-effort]");
    const level =
      column?.querySelector<HTMLElement>(
        '[data-effort-level][aria-checked="true"]:not(:disabled)',
      ) ?? column?.querySelector<HTMLElement>("[data-effort-level]:not(:disabled)");
    // No aria-checked here: an On switch is checked but is not where focus belongs.
    return (
      level ??
      (rows === "any"
        ? (popupRef.current?.querySelector<HTMLElement>("[data-effort-row]:not(:disabled)") ?? null)
        : null)
    );
  };
  const focusEffort = (rows: "levels" | "any") => {
    const row = findEffort(rows);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "nearest" });
    return row != null;
  };
  const openTarget = (target: "effort" | "permissions") => {
    if (target === "effort") {
      focusEffort("any");
      return;
    }
    popupRef.current
      ?.querySelector<HTMLButtonElement>("[data-composer-permissions-trigger]")
      ?.click();
  };

  const expandModels = () => {
    morphFrom.current = {
      parts: captureMorphParts(modelRowRef.current),
      // The provider rail marks its chosen tab too, so the target is a part inside a chosen row.
      into: "[data-glide-chosen]",
    };
    resizeFrame(() => setShowModels(true));
    (isCoarsePointer ? popupRef.current : searchInputRef.current)?.focus({ preventScroll: true });
  };
  const chosenModelRow = () =>
    popupRef.current
      ?.querySelector("[data-glide-chosen] [data-model-morph]")
      ?.closest("[data-glide-chosen]");
  const collapseModels = (row = chosenModelRow()) => {
    morphFrom.current = { parts: captureMorphParts(row), into: "[data-model-picker-top]" };
    resizeFrame(() => setShowModels(false));
    if (!focusEffort("any")) modelRowRef.current?.focus({ preventScroll: true });
  };

  const handleInstanceModelChange = (instanceId: ProviderInstanceId, model: string) => {
    if (props.disabled) return;
    props.onInstanceModelChange(instanceId, model);
    if (!docked) {
      setIsMenuOpen(false);
      return;
    }
    if (effortFirst && showModels) {
      collapseModels(
        popupRef.current?.querySelector(
          `[data-model-key="${CSS.escape(modelPickerModelKey(instanceId, model))}"]`,
        ) ?? chosenModelRow(),
      );
    }
    // The band renders the new model's levels on commit.
    ownerWindow.requestAnimationFrame(() => focusEffort("levels"));
  };

  const shortcutLabel = props.keybindings
    ? shortcutLabelForCommand(props.keybindings, "modelPicker.toggle")
    : null;
  const selectedEntries = props.selectedModels?.map((selection) => {
    const entry = props.instanceEntries.find(
      (candidate) => candidate.instanceId === selection.instanceId,
    );
    const model = resolveModelPickerSelectedModel({
      driverKind: entry?.driverKind,
      model: selection.model,
      options: props.modelOptionsByInstance.get(selection.instanceId) ?? [],
    });
    return {
      ...selection,
      entry,
      label: model
        ? withUnavailable(getTriggerDisplayModelName(model, entry?.driverKind), model.isUnavailable)
        : selection.model,
      fullLabel: model
        ? withUnavailable(getDisplayModelName(model), model.isUnavailable)
        : selection.model,
    };
  });
  const multipleLabel = selectedEntries
    ? selectedEntries.length === 0
      ? gt`Choose models`
      : selectedEntries.length > 2
        ? gt`${plural(
            { count: selectedEntries.length - 2 },
            {
              one: part`${{
                models: selectedEntries
                  .slice(0, 2)
                  .map((selection) => selection.label)
                  .join(", "),
              }}, ${{ count: selectedEntries.length - 2 }} more`,
              other: part`${{
                models: selectedEntries
                  .slice(0, 2)
                  .map((selection) => selection.label)
                  .join(", "),
              }}, ${{ count: selectedEntries.length - 2 }} more`,
            },
          )}`
        : selectedEntries.map((selection) => selection.label).join(", ")
    : undefined;
  const allModelNames = selectedEntries
    ? selectedEntries.map((selection) => selection.fullLabel).join(", ") || gt`Choose models`
    : undefined;
  const triggerTooltipContent = [
    props.triggerLabel ?? allModelNames ?? triggerLabel,
    props.triggerDetail,
    shortcutLabel,
  ]
    .filter(Boolean)
    .join(" · ");

  const triggerText = props.triggerLabel ?? multipleLabel ?? triggerTitle;
  const triggerTextContent = docked ? <GlassPopupText>{triggerText}</GlassPopupText> : triggerText;
  const triggerTextProps = {
    className: cn(
      "min-w-0 flex-1 overflow-hidden truncate",
      // Long names such as "Fusion (Claude Opus 5.5 Medium + SWE-2 High)" would push the composer.
      props.isComposerOwned && "max-w-56",
    ),
    "data-chat-provider-model-picker-label": "true",
  } as const;

  const picker = (
    <ModelPickerContent
      searchInputRef={searchInputRef}
      environmentId={props.environmentId}
      workspaceCwd={props.workspaceCwd ?? null}
      activeInstanceId={activeInstanceId}
      model={props.model}
      {...(props.selectedModels !== undefined ? { selectedModels: props.selectedModels } : {})}
      {...(props.onToggleModel
        ? {
            onToggleModel: (instanceId: ProviderInstanceId, model: string) => {
              if (!props.disabled) props.onToggleModel?.(instanceId, model);
            },
          }
        : {})}
      lockedProvider={props.lockedProvider}
      lockedContinuationGroupKey={props.lockedContinuationGroupKey ?? null}
      instanceEntries={props.instanceEntries}
      {...(props.keybindings ? { keybindings: props.keybindings } : {})}
      modelOptionsByInstance={props.modelOptionsByInstance}
      terminalOpen={props.terminalOpen ?? false}
      onRequestClose={() => {
        if (effortFirst && showModels) collapseModels();
        else setIsMenuOpen(false);
      }}
      {...(props.onOpenProviderSetup ? { onOpenProviderSetup: props.onOpenProviderSetup } : {})}
      {...(props.onAddProvider
        ? {
            onAddProvider: () => {
              setIsMenuOpen(false);
              props.onAddProvider?.();
            },
          }
        : {})}
      getModelDisabledReason={(instanceId, model) =>
        props.disabled
          ? gt`Model picker is disabled`
          : (props.getModelDisabledReason?.(instanceId, model) ?? null)
      }
      onInstanceModelChange={handleInstanceModelChange}
      {...(docked
        ? {
            docked,
            onFocusEffort: () => void focusEffort("any"),
            // Inside the fixed height, so switching to or from a ChatGPT plan never resizes it.
            ...(props.selectedModels === undefined
              ? { listFooter: <ChatGptSharingControl provider={activeEntry?.snapshot ?? null} /> }
              : {}),
          }
        : {})}
    />
  );

  const trigger = (
    <PopoverTrigger
      render={
        <ComposerControl
          ref={triggerRef}
          aria-label={[
            props.triggerAriaLabel ?? props.triggerLabel ?? allModelNames ?? triggerLabel,
            props.triggerDetail,
          ]
            .filter(Boolean)
            .join(", ")}
          size={size}
          data-chat-provider-model-picker="true"
          data-composer-shortcut={props.triggerShortcuts}
          onClick={(event) => {
            if (!isMenuOpen || !docked) return;
            const target = takeOpenTarget(triggerRef.current);
            if (!target) return;
            // A shortcut aimed at the open picker moves within it instead of closing it.
            (
              event as typeof event & { preventBaseUIHandler?: () => void }
            ).preventBaseUIHandler?.();
            openTarget(target);
          }}
          className={cn(
            "min-w-0 shrink justify-between whitespace-nowrap",
            props.compact ? "max-w-42 shrink-0" : !props.isComposerOwned && "max-w-48 sm:max-w-56",
            props.triggerClassName,
            // The glass answers for hover and press. Its body adds p-0.5 and a 1px rim: 32px, as
            // tall as the mic and send buttons.
            docked &&
              "h-[calc(2rem-0.25rem-2px)] rounded-full hover:bg-transparent data-pressed:bg-transparent",
          )}
          disabled={props.disabled}
        />
      }
    >
      <span className={cn("flex min-w-0 flex-1 items-center", size === "xs" ? "gap-1" : "gap-1.5")}>
        {selectedEntries && props.triggerLabel === undefined ? (
          <span
            data-chat-provider-model-picker-icon
            className="flex shrink-0 items-center -space-x-1"
            aria-hidden="true"
          >
            {selectedEntries
              .slice(0, 3)
              .map((selection) =>
                selection.entry ? (
                  <ProviderInstanceIcon
                    key={`${selection.instanceId}:${selection.model}`}
                    driverKind={selection.entry.driverKind}
                    displayName={selection.entry.displayName}
                    accentColor={selection.entry.accentColor}
                    acpRegistryAgentId={selection.entry.acpRegistryAgentId}
                    acpRegistryIconUrl={selection.entry.acpRegistryIconUrl}
                    className="size-4 rounded-full bg-(--chat-composer-glass-surface,var(--background)) ring-2 ring-(--chat-composer-glass-surface,var(--background))"
                    iconClassName="size-4"
                  />
                ) : null,
              )}
            {selectedEntries.length > 3 ? (
              <span className="relative z-30 flex size-4 items-center justify-center rounded-full bg-(--chat-composer-glass-surface,var(--background)) text-3xs ring-2 ring-(--chat-composer-glass-surface,var(--background))">
                +{selectedEntries.length - 3}
              </span>
            ) : null}
          </span>
        ) : activeEntry && props.triggerLabel === undefined ? (
          // Narrow compacted composers hide the provider icon before truncating the name.
          <span
            data-chat-provider-model-picker-icon
            data-glass-tint=""
            data-glass-char={docked ? "" : undefined}
            className={docked ? "flex shrink-0 items-center" : "contents"}
          >
            <ProviderInstanceIcon
              driverKind={activeEntry.driverKind}
              displayName={activeEntry.displayName}
              accentColor={activeEntry.accentColor}
              acpRegistryAgentId={activeEntry.acpRegistryAgentId}
              acpRegistryIconUrl={activeEntry.acpRegistryIconUrl}
              showBadge={showInstanceBadge}
              badgeText={instanceBadgeText}
              className="h-4"
              size="compact"
              // The control's -mx-0.5 on SVGs would let the tab cover more of the logo.
              iconClassName={cn("size-4 mx-0!", props.activeProviderIconClassName)}
              indicatorBackground={props.instanceIndicatorBackground ?? "var(--contrast-input)"}
            />
          </span>
        ) : null}
        {props.isComposerOwned ? (
          <span {...triggerTextProps}>{triggerTextContent}</span>
        ) : (
          <SharedTooltipTrigger
            render={<span {...triggerTextProps} />}
            label={triggerTooltipContent}
          >
            {triggerTextContent}
          </SharedTooltipTrigger>
        )}
        {props.triggerSuffix}
        {selectedModel?.isUnavailable && !selectedEntries && props.triggerLabel === undefined ? (
          <Badge variant="outline" size="sm">
            <T context="badge on a model that cannot be selected">Unavailable</T>
          </Badge>
        ) : null}
      </span>
    </PopoverTrigger>
  );

  return (
    <Popover
      open={isMenuOpen}
      onOpenChange={(open, details) => {
        if (props.disabled) {
          setIsMenuOpen(false);
          return;
        }
        if (!open && details.reason === "escape-key" && effortFirst && showModels) {
          details.cancel();
          collapseModels();
          return;
        }
        if (open && details.reason === "trigger-press" && docked && !props.selectedModels) {
          setEffortFirst(true);
          setShowModels(false);
        }
        setIsMenuOpen(open);
      }}
      onOpenChangeComplete={(open) => {
        if (!open) {
          setEffortFirst(false);
          setShowModels(false);
        }
        const target = takeOpenTarget(triggerRef.current);
        if (open && docked && target) openTarget(target);
      }}
    >
      <GlassPopupContext value={docked ? glass : null}>
        {docked ? (
          <span ref={glassAnchorRef} className="flex min-w-0 shrink">
            <GlassButtonGroup size="sm" material="clear" className="min-w-0 shrink">
              {trigger}
            </GlassButtonGroup>
          </span>
        ) : (
          trigger
        )}
        <PopoverPopup
          {...(props.isComposerOwned ? composerFloatingLayerProps : {})}
          aria-label={gt`Choose model`}
          ref={(popup) => {
            popupRef.current = popup;
            const unlock = lockBackgroundScroll(popup);
            return () => {
              popupRef.current = null;
              unlock?.();
            };
          }}
          initialFocus={() =>
            isCoarsePointer
              ? popupRef.current
              : compact
                ? (findEffort("any") ?? modelRowRef.current)
                : searchInputRef.current
          }
          align={popupAlign}
          // Docked, the popup opens above the composer and slides over it when that space is short,
          // so a short window gets its full height (Floating UI sizes to the viewport) instead of a sliver.
          // The trigger becomes the card, which lies over it edge on edge.
          {...(docked
            ? {
                anchor: heldGlassAnchor,
                sideOffset: ({ anchor }: { anchor: { height: number } }) => -anchor.height,
                side: "top" as const,
                collisionAvoidance: { side: "shift", align: "shift" } as const,
              }
            : {})}
          // Docked, the popup is pinned to the positioner's corner or center over the trigger, so it
          // grows and shrinks around that point while the positioner already holds the final size.
          className={cn(
            "before:hidden",
            docked && popupAlign === "end" && "left-auto! right-0!",
            docked && popupAlign === "center" && "left-1/2! -translate-x-1/2",
          )}
          padding="none"
          variant="card"
          touchBackdrop
        >
          {props.effortColumn ? (
            <div
              ref={frameRef}
              data-model-picker-frame
              // Bottom-aligned: the popup opens above the composer, so while it grows or shrinks
              // the levels and footer hold still and the top edge moves. One width for both views
              // (inside the viewport's 5px collision padding and the glass popup's 0.25rem padding), so a
              // switch only changes height.
              className="flex max-h-(--available-height) w-100 max-w-[calc(100vw-10px-0.5rem)] flex-col justify-end overflow-hidden has-data-[effort-dense]:w-112"
            >
              {/* One fixed height for the list and the effort band under it, so a model with more
                options shortens the list instead of resizing the popup. Short windows shrink it
                and keep the footer. */}
              <div className={cn("flex min-h-0 flex-col", !compact && "h-104 max-sm:h-auto")}>
                {compact ? (
                  <div data-model-picker-top className="flex shrink-0 justify-center px-1.5 pt-1.5">
                    <button
                      ref={modelRowRef}
                      type="button"
                      aria-expanded={false}
                      aria-label={gt`Change model: ${{ model: triggerLabel }}`}
                      className="flex h-8 max-w-full cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm outline-none hover:bg-foreground/[0.07] focus-visible:bg-foreground/[0.07] [&>svg:last-child]:text-muted-foreground"
                      onClick={expandModels}
                      onKeyDown={(event) => {
                        if (event.key !== "ArrowDown") return;
                        event.preventDefault();
                        focusEffort("any");
                      }}
                    >
                      {activeEntry ? (
                        <span data-model-morph="icon" className="flex shrink-0">
                          <ProviderInstanceIcon
                            driverKind={activeEntry.driverKind}
                            displayName={activeEntry.displayName}
                            accentColor={activeEntry.accentColor}
                            acpRegistryAgentId={activeEntry.acpRegistryAgentId}
                            acpRegistryIconUrl={activeEntry.acpRegistryIconUrl}
                            showBadge={showInstanceBadge}
                            badgeText={instanceBadgeText}
                            className="h-4"
                            size="compact"
                            iconClassName={cn("size-4", props.activeProviderIconClassName)}
                          />
                        </span>
                      ) : null}
                      <span data-model-morph="name" className="min-w-0 truncate font-medium">
                        {triggerLabel}
                      </span>
                      {/* Up: the list opens above, growing the popup upward. */}
                      <ChevronUpIcon aria-hidden="true" className="size-3.5 shrink-0" />
                    </button>
                  </div>
                ) : (
                  <div
                    data-model-picker-top
                    className="flex min-h-0 flex-1 flex-col overflow-clip max-sm:flex-none"
                  >
                    {/* Rides the rising glass top edge on the GPU compositor so the search bar and top rows stay flush beneath the rim. */}
                    <div data-glass-resize-ride className="flex min-h-0 flex-1 flex-col">
                      {picker}
                    </div>
                  </div>
                )}
                <div
                  data-model-picker-effort
                  className="shrink-0 empty:hidden"
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowUp" || event.altKey || event.ctrlKey || event.metaKey)
                      return;
                    // An option's menu is a React child, but Up moves through its own items.
                    if (!event.currentTarget.contains(event.target as Node)) return;
                    event.preventDefault();
                    event.stopPropagation();
                    (compact ? modelRowRef.current : searchInputRef.current)?.focus();
                  }}
                >
                  {props.effortColumn}
                </div>
              </div>
              {props.footer}
            </div>
          ) : (
            picker
          )}
          {props.selectedModels === undefined && !docked ? (
            <ChatGptSharingControl provider={activeEntry?.snapshot ?? null} />
          ) : null}
        </PopoverPopup>
      </GlassPopupContext>
    </Popover>
  );
});
