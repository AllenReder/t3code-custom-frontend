import {
  createContext,
  use,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type Ref,
  type RefCallback,
} from "react";

import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";

import { GlassPopupAnchor, useGlassPopup, type GlassPopup } from "../liquid-glass/glass-popup";
import { lastInputWasKeyboard } from "./glassLastInput";
import { glassTuning } from "./glassTuning";

/** How a popup comes out of its trigger: a menu grows, a select stretches, a popover morphs. */
export type PopupMotion = "menu" | "select" | "popover";

const OPENING = { menu: "grow", select: "stretch", popover: "morph" } as const;

/**
 * The kit's popup of one Base UI root, and the triggers that can open it. The kit wants the
 * control that opens a popup to be the glass the popup grows out of. Triggers here are Base UI
 * elements of every shape, so the popup draws that glass itself, in a ghost host laid over the
 * trigger that opened it (`PopupGlassGhost`), and the trigger keeps its own markup.
 */
export interface PopupGlass {
  readonly popup: GlassPopup;
  readonly motion: PopupMotion;
  readonly subscribe: (listener: () => void) => () => void;
  readonly hasTrigger: () => boolean;
  readonly register: (element: HTMLElement) => () => void;
  /** The trigger that is open, else the last one registered. */
  readonly activeTrigger: () => HTMLElement | null;
}

function createPopupGlass(popup: GlassPopup, motion: PopupMotion): PopupGlass {
  const triggers = new Set<HTMLElement>();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());
  return {
    popup,
    motion,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    hasTrigger: () => triggers.size > 0,
    register: (element) => {
      triggers.add(element);
      emit();
      return () => {
        triggers.delete(element);
        emit();
      };
    },
    activeTrigger: () => {
      const all = [...triggers];
      return (
        all.find(
          (element) =>
            element.hasAttribute("data-popup-open") ||
            element.getAttribute("aria-expanded") === "true",
        ) ??
        all.at(-1) ??
        null
      );
    },
  };
}

const PopupGlassContext = createContext<PopupGlass | null>(null);
export const PopupGlassProvider = PopupGlassContext;

/** One popup for a root. Provide it to the trigger and the popup of that root. */
export function usePopupGlass(motion: PopupMotion): PopupGlass {
  // `side`: a popover above its trigger comes up out of it and one below comes down, not both from above.
  const popup = useGlassPopup({ opening: OPENING[motion], from: "side" });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands the tint and blur to the kit's popup, which keeps them outside React
  useLayoutEffect(() => popup.setTuning(glassTuning("popup")), [popup]);
  // One store for the root's lifetime: the triggers register into it.
  const [glass] = useState(() => createPopupGlass(popup, motion));
  return glass;
}

export const usePopupGlassContext = () => use(PopupGlassContext);

/** Calls each ref with the element and undoes each one on detach, callbacks that return a cleanup included. */
function composeRefs<T>(...refs: ReadonlyArray<Ref<T> | undefined>): RefCallback<T> {
  return (element) => {
    const cleanups = refs.map((ref) => {
      if (typeof ref === "function") return ref(element);
      if (ref) ref.current = element;
      return undefined;
    });
    return () => {
      refs.forEach((ref, index) => {
        const cleanup = cleanups[index];
        if (typeof cleanup === "function") cleanup();
        else if (typeof ref === "function") ref(null);
        else if (ref) ref.current = null;
      });
    };
  };
}

/** A ref for a trigger element: it tells the root's popup where it grows from. */
export function popupTriggerRef(glass: PopupGlass | null, ref?: Ref<HTMLElement>) {
  return composeRefs<HTMLElement>(
    (element) => (element && glass ? glass.register(element) : undefined),
    ref,
  );
}

const isElement = (value: unknown): value is Element =>
  typeof value === "object" && value !== null && (value as Node).nodeType === 1;

const isRef = (value: unknown): value is { readonly current: unknown } =>
  typeof value === "object" && value !== null && "current" in value;

/**
 * The element a popup's `anchor` names, once it is in the page. A function or a rect is virtual:
 * it says where the popup lies, and there is no element for the glass to grow out of.
 */
function anchorElement(anchor: unknown): Element | null {
  if (isElement(anchor)) return anchor;
  return isRef(anchor) && isElement(anchor.current) ? anchor.current : null;
}

/**
 * Whether this popup draws kit glass. A control has to have opened it, so a popup with no trigger
 * (a completion list under a textarea) and a submenu, a hover card or any `plain` popup are plain
 * glass panels, and so is one anchored to a virtual rect. An `anchor` that is an element (or a ref
 * to one) only moves where the glass grows out of: that element, not the trigger.
 */
export function usePopupGlassMode(
  glass: PopupGlass | null,
  plain: boolean,
  anchor?: unknown,
): PopupGlass | null {
  const hasTrigger = useSyncExternalStore(
    glass?.subscribe ?? noSubscribe,
    glass?.hasTrigger ?? noTrigger,
  );
  const real = anchor == null || isElement(anchor) || isRef(anchor);
  return glass && hasTrigger && real && !plain ? glass : null;
}

/**
 * What a glass popup's element carries: the kit finds the popup by `data-glass-popup`, and index.css
 * styles it by the motion it opens with.
 */
export function glassPopupAttributes(glass: PopupGlass | null) {
  return glass
    ? { "data-glass-popup": "", "data-glass-skip": "", "data-glass-motion": glass.motion }
    : undefined;
}

const noSubscribe = () => () => {};
const noTrigger = () => false;

/**
 * The kit's anchor, laid over the trigger that opened the popup, or over the element the popup is
 * anchored to. It draws the control's share of the glass; the popup's own canvas draws the rest. It mounts and unmounts with the popup, so a
 * page of closed menus holds no glass. Render it inside the popup's portal.
 */
export function PopupGlassGhost({
  glass,
  anchor,
}: {
  readonly glass: PopupGlass;
  /** The popup's `anchor`: when it is an element, the glass grows out of that, not the trigger. */
  readonly anchor?: unknown;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- follows the trigger's box with the DOM, outside React
  useLayoutEffect(() => {
    const host = hostRef.current;
    const trigger = anchorElement(anchor) ?? glass.activeTrigger();
    if (!host || !trigger) return;
    const doc = host.ownerDocument;
    const view = doc.defaultView;
    glass.popup.setByKey(lastInputWasKeyboard(doc));
    const place = () => {
      // The trigger may be gone while the popup closes: the host stays where it last was.
      if (!trigger.isConnected) return;
      const box = trigger.getBoundingClientRect();
      host.style.left = `${box.left}px`;
      host.style.top = `${box.top}px`;
      host.style.width = `${box.width}px`;
      host.style.height = `${box.height}px`;
    };
    place();
    const stopObserving = observeResize(trigger, place);
    view?.addEventListener("resize", place);
    view?.addEventListener("scroll", place, { capture: true, passive: true });
    return () => {
      stopObserving();
      view?.removeEventListener("resize", place);
      view?.removeEventListener("scroll", place, { capture: true });
    };
  }, [glass, anchor]);
  return (
    <div
      ref={hostRef}
      aria-hidden
      data-glass-ghost=""
      data-glass-host=""
      // A stretching list leaves the trigger's label on top of its own look: only the neck and the list are glass.
      className={cn(
        "pointer-events-none fixed z-[130]",
        glass.motion === "select" && "[&_canvas]:invisible",
      )}
    >
      <GlassPopupAnchor popup={glass.popup} />
    </div>
  );
}
