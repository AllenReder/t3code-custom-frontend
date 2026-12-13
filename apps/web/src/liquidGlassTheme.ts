/**
 * The look every liquid glass shares, set here and read by the kit (components/liquid-glass).
 * Kept free of imports: the kit reads it, and liquidGlassSettings.ts already imports the kit.
 */

/**
 * The drop shadow the glass itself draws under controls (buttons, button groups, popup triggers,
 * a moving lens), in the kit's design units (a 120 px tall glass). These are a pressed control's;
 * the kit eases a control at rest to 0.55× the strength, 0.6× the softness and 0.5× the offset.
 * The kit's own were 0.12 / 34 / 22.
 */
export const GLASS_CONTROL_SHADOW = { strength: 0.06, softness: 28, offset: 12 };

/**
 * How a control's glass is lit, × the kit's full light: the lighting the kit gives its fields.
 * At full light the rim's mirror of the page and the top and inner shading read as a grey bead
 * with a dark ring on a light page.
 */
export const GLASS_CONTROL_LIGHT = {
  rim: 0.75,
  inner: 0.25,
  reflection: 0.25,
  caustic: 0.25,
  mirror: 0.25,
};

/**
 * The line just inside the rim of every card and popup surface: black on light glass, white on
 * dark, both as wide. Controls draw none; their rim light is their edge.
 */
export const GLASS_CARD_LINE = { width: 0.95, lightAlpha: 0.08, darkAlpha: 0.15 };
