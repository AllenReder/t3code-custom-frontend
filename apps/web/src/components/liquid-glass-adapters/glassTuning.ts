export type GlassSurfaceKind = "panel" | "popup" | "dialog" | "control";

/** Left out, a field keeps the kit's own default. */
export interface GlassTuning {
  readonly tint?: number;
  readonly blur?: number;
}

/**
 * The one source of tint and blur for kit glass, spread into every glass: LG-12 will feed user
 * settings through it.
 */
export function glassTuning(_kind: GlassSurfaceKind): GlassTuning {
  return {};
}
