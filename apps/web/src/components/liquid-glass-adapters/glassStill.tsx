import { GlassLayer, type GlassOptics } from "../liquid-glass/glass-layer";
import { glassTuning } from "./glassTuning";

/**
 * Spread on the host of a tinted glass that holds still: a badge, a key cap or an alert. The fill
 * must be opaque: the kit flattens a translucent one over its nearest ancestor's colour with that
 * colour's alpha dropped, so a key cap in a 2.5% white footer drew white. Mix over `var(--background)`.
 */
export const STILL_GLASS_HOST = { "data-glass-host": "" } as const;

// The face stays the host's flat colour, so the text's contrast is the tokens' own. The kit's inner
// shading, top reflection and warm caustic each darken or lift it by a tenth or more, and the rim
// light keeps only a hairline.
const STILL_OPTICS: GlassOptics = { inner: 0, reflection: 0, caustic: 0, fresnel: 0, rim: 0.6 };

/** The host's first child. Never swells or melts into a neighbour, so a row of badges stays apart. */
export function TintedGlass() {
  return (
    <GlassLayer material="tinted" swell={false} optics={STILL_OPTICS} {...glassTuning("control")} />
  );
}

/**
 * The focus ring of a host whose glass has drawn: the host's own ring is a box-shadow, which the
 * kit clears once its glass draws.
 */
export const STILL_GLASS_FOCUS_RING =
  "data-glass-ready:focus-visible:outline-2 data-glass-ready:focus-visible:outline-solid data-glass-ready:focus-visible:-outline-offset-2 data-glass-ready:focus-visible:outline-ring";
