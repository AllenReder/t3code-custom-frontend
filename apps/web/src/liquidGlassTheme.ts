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

/**
 * The frost of every card and popup surface: what shows through is blurred this many px, wholly
 * (frostMix 1, as heavy at the rim as in the middle) and 1.5 times as vivid; dark glass is tinted
 * this grey. The kit frosts from ever smaller copies of the page as the blur grows: past about
 * 6 px dark text behind turns into blocky smudges.
 */
export const GLASS_CARD_FROST = {
  blur: 6,
  frostMix: 1,
  frostEdge: 1,
  saturation: 1.5,
  darkTint: "#282828",
};

/**
 * The frost of glass whose text is read while the page moves under it: fields (GlassInput, the find
 * bars) and the timeline's scroll-to-end pill. Other controls are clear, as the kit draws them.
 */
export const GLASS_FIELD_FROST = { blur: 3.5 };

/**
 * A card attached to the composer (its banners and drawers): how much more tint covers it than the
 * Glass tint setting gives every glass, so it reads as part of the composer over the chat behind.
 */
export const GLASS_ATTACHED_TINT_ADD = 0.3;
