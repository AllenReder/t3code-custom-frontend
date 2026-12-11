import { GlassLayer } from "../liquid-glass/glass-layer";
import { glassTuning } from "./glassTuning";

/**
 * Spread on the host of a tinted glass that holds still: a badge, a key cap or an alert. The glass
 * takes the host's own CSS fill and border, so the look at rest is the host's until the glass draws.
 */
export const STILL_GLASS_HOST = { "data-glass-host": "" } as const;

/** The host's first child. Never swells or melts into a neighbour, so a row of badges stays apart. */
export function TintedGlass() {
  return <GlassLayer material="tinted" swell={false} {...glassTuning("control")} />;
}

/**
 * The focus ring of a host whose glass has drawn: the host's own ring is a box-shadow, which the
 * kit clears once its glass draws.
 */
export const STILL_GLASS_FOCUS_RING =
  "data-glass-ready:focus-visible:outline-2 data-glass-ready:focus-visible:outline-solid data-glass-ready:focus-visible:-outline-offset-2 data-glass-ready:focus-visible:outline-ring";
