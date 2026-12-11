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
import { lastInputWasKeyboard } from "./glassPopupHold";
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
  const popup = useGlassPopup({ opening: OPENING[motion] });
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

/**
 * Whether this popup draws kit glass. It needs a trigger to grow from, and no `anchor` that puts
 * it somewhere else; a submenu, a hover card and an input's list are plain glass panels.
 */
export function usePopupGlassMode(glass: PopupGlass | null, plain: boolean): PopupGlass | null {
  const hasTrigger = useSyncExternalStore(
    glass?.subscribe ?? noSubscribe,
    glass?.hasTrigger ?? noTrigger,
  );
  return glass && hasTrigger && !plain ? glass : null;
}

const noSubscribe = () => () => {};
const noTrigger = () => false;

/**
 * The kit's anchor, laid over the trigger that opened the popup. It draws the control's share of
 * the glass; the popup's own canvas draws the rest. It mounts and unmounts with the popup, so a
 * page of closed menus holds no glass. Render it inside the popup's portal.
 */
export function PopupGlassGhost({ glass }: { readonly glass: PopupGlass }) {
  const hostRef = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- follows the trigger's box with the DOM, outside React
  useLayoutEffect(() => {
    const host = hostRef.current;
    const trigger = glass.activeTrigger();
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
  }, [glass]);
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
