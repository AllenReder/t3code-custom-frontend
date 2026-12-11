import type { GlassOptics } from "../liquid-glass/glass-layer";
import { SURFACE_CARD } from "../liquid-glass/glass-popup";
import { glassTuning } from "./glassTuning";

// GlassCard's own optics, which its file does not export: a card has no light of its own and its
// rim bends the page towards its centre. The popup surfaces are this glass with SURFACE_CARD's values.
const CARD_OPTICS: GlassOptics = {
  bendMode: "radial",
  frostMix: 1,
  frostEdge: 1,
  saturation: 1.5,
  refraction: 1,
  bendDepth: 0.7,
  bendCurve: 12,
  dispersion: 0,
  magnify: 0,
  light: 0,
  cursorLight: false,
  shadow: 0,
};

/**
 * The look of every surface that opens over the page (dialogs, menus, toasts): a 60% tint over a
 * 10.25px frost. For a `GlassLayer` that cannot be a `GlassCard`, such as one that moves.
 */
export function popupGlassProps() {
  return {
    tint: SURFACE_CARD.tint,
    blur: SURFACE_CARD.blur,
    optics: { ...CARD_OPTICS, ...SURFACE_CARD.optics },
    ...glassTuning("popup"),
  };
}
