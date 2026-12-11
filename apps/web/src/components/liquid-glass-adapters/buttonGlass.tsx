import {
  createContext,
  use,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
} from "react";

import { GlassLayer, type GlassLayerProps, type GlassMaterial } from "../liquid-glass/glass-layer";
import { glassTuning } from "./glassTuning";

export interface ButtonGlassSpec {
  readonly material: GlassMaterial;
  /**
   * `rest`: the glass is the button's look, so it mounts with the button. `touch`: the button keeps
   * its CSS look until the pointer or the keyboard reaches it, because every mounted layer costs
   * frames whenever anything near it moves, and clear glass redraws on scroll.
   */
  readonly mount: "rest" | "touch";
  /** The glass's own settings, for a control that is not a button (a text field holds still). */
  readonly layer?: Omit<GlassLayerProps, "material" | "pull">;
}

export interface ButtonGlassScopeValue {
  readonly pull: boolean;
  readonly mount?: "rest";
}

/** What a button's glass takes from the controls around it (a split button joins its halves). */
export const ButtonGlassScope = createContext<ButtonGlassScopeValue>({ pull: true });

// Long enough for the glass to settle after the pointer leaves.
const RELEASE_MS = 900;

/**
 * The glass of one button. Spread `hostProps` on the host and render `wrap(children)` inside it.
 * A `touch` layer is released once the pointer has left and the glass is not showing (a ghost
 * button is transparent again), so the page does not keep a layer for every button the pointer
 * passed over.
 */
export function useButtonGlass(spec: ButtonGlassSpec | null, pull: boolean | undefined) {
  const scope = use(ButtonGlassScope);
  const [touched, setTouched] = useState(false);
  const releaseTimer = useRef(0);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the release timer is a timer held until unmount
  useEffect(() => () => window.clearTimeout(releaseTimer.current), []);

  if (!spec) return { hostProps: undefined, wrap: (children: ReactNode) => children };

  const touch = () => {
    window.clearTimeout(releaseTimer.current);
    setTouched(true);
  };
  const release = (event: { readonly currentTarget: Element }) => {
    const host = event.currentTarget;
    window.clearTimeout(releaseTimer.current);
    releaseTimer.current = window.setTimeout(() => {
      if (
        !host.matches(":hover, :focus-visible, :has(:focus-visible), :active") &&
        !host.hasAttribute("data-glass-ready")
      ) {
        setTouched(false);
      }
    }, RELEASE_MS);
  };

  const mount = scope.mount ?? spec.mount;
  const mounted = mount === "rest" || touched;
  const touchHandlers =
    mount === "touch"
      ? {
          onPointerEnter: touch,
          onPointerDown: touch,
          onFocus: (event: FocusEvent<HTMLElement>) => {
            if (event.currentTarget.matches(":focus-visible, :has(:focus-visible)")) touch();
          },
          onPointerLeave: release,
          onBlur: release,
        }
      : undefined;

  return {
    hostProps: { ...touchHandlers, ...(mounted ? { "data-glass-host": "" } : undefined) },
    // The layer is the host's first child (the kit's rule). The wrapper keeps the same shape
    // before and after the layer mounts: a press that mounts it must not recreate the label's
    // nodes, or the browser drops the click whose mousedown landed on one of them.
    wrap: (children: ReactNode) => (
      <>
        {mounted ? (
          <GlassLayer
            material={spec.material}
            pull={pull ?? scope.pull}
            {...spec.layer}
            {...glassTuning("control")}
          />
        ) : null}
        {children}
      </>
    ),
  };
}
