import type { GlassOptics } from "../liquid-glass/glass-layer";
import type { ButtonGlassSpec } from "./buttonGlass";

// GlassInput's glass (glass-input.tsx, which needs @ui-sdk and is not vendored): Button's glass with
// a frosted face that takes a quarter of the kit's light and a hairline of dark on its very edge.
const FIELD_OPTICS: GlassOptics = {
  outlineColor: "#000000",
  outlineAlpha: 0.13,
  outlineWidth: 0.85,
  inner: 0.25,
  reflection: 0.25,
  caustic: 0.25,
  rim: 0.75,
  mirror: 0.25,
  saturation: 2,
  shadow: 1.74,
  shadowSoftness: 4.17,
  shadowOffset: 1.82,
  shadowFlush: true,
};

/**
 * What a text field's glass is. The kit's clear glass redraws when the page behind it scrolls, and
 * a settings page holds dozens of fields, so a field keeps its CSS look (`field-glass`) until the
 * pointer or the keyboard reaches it.
 */
export const fieldGlass: ButtonGlassSpec = {
  material: "clear",
  mount: "touch",
  layer: { swell: false, tint: 0.74, blur: 3.5, optics: FIELD_OPTICS },
};

/**
 * The look of a field whose glass has drawn: the host's border and ring are a box-shadow and a
 * border, which the kit clears, so the focus and invalid states draw an outline instead.
 */
export const FIELD_GLASS_RING =
  "data-glass-ready:before:hidden data-glass-ready:has-focus-visible:outline-2 data-glass-ready:has-focus-visible:outline-solid data-glass-ready:has-focus-visible:-outline-offset-2 data-glass-ready:has-focus-visible:outline-ring data-glass-ready:has-aria-invalid:outline-2 data-glass-ready:has-aria-invalid:outline-solid data-glass-ready:has-aria-invalid:-outline-offset-2 data-glass-ready:has-aria-invalid:outline-destructive/48";
