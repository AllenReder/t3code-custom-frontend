/** A run of sidebar rows, px from the top of the list's content or of the blur layer. */
export interface Band {
  top: number;
  bottom: number;
}

/**
 * The top and bottom insets, in px, of a computed `clip-path: inset(...)` on a box `height` px
 * tall, or null for any other value. A shorter list repeats its first value, as the shorthand does.
 */
export function clipInsetOf(clipPath: string, height: number) {
  const match = /^inset\((.*)\)$/.exec(clipPath);
  if (!match) return null;
  const values = match[1]!
    .split(" ")
    .map((token) => (token.endsWith("%") ? (parseFloat(token) * height) / 100 : parseFloat(token)));
  if (values.some(Number.isNaN)) return null;
  return { top: values[0]!, bottom: values[2] ?? values[0]! };
}

/** Smootherstep from clear to full: a linear fade's kinks read as lines where the blur begins. */
const RAMP = [0, 0.009, 0.058, 0.163, 0.317, 0.5, 0.683, 0.837, 0.942, 0.991, 1];

/** Rows sorted by top, joined into bands wherever the gap between them is under `gap` px. */
export function bandsOf(rows: readonly Band[], gap: number): Band[] {
  const bands: Band[] = [];
  for (const row of rows) {
    const last = bands.at(-1);
    if (last && row.top - last.bottom < gap) last.bottom = Math.max(last.bottom, row.bottom);
    else bands.push({ top: row.top, bottom: row.bottom });
  }
  return bands;
}

/**
 * The blur layer's mask: each band in full where it is in view (`shown`, in the layer's px),
 * fading out over `fade` px beyond it, and clear everywhere else. One gradient, which liquid
 * glass can read as well.
 */
export function bandMask(bands: readonly Band[], shown: Band, fade: number): string {
  const stops: string[] = [];
  for (const band of bands) {
    const top = Math.max(band.top, shown.top);
    const bottom = Math.min(band.bottom, shown.bottom);
    if (bottom <= top) continue;
    RAMP.forEach((alpha, i) =>
      stops.push(`rgb(0 0 0 / ${alpha}) ${px(top - fade * (1 - i / 10))}`),
    );
    RAMP.toReversed().forEach((alpha, i) =>
      stops.push(`rgb(0 0 0 / ${alpha}) ${px(bottom + (fade * i) / 10)}`),
    );
  }
  return stops.length > 0
    ? `linear-gradient(to bottom, ${stops.join(", ")})`
    : "linear-gradient(transparent, transparent)";
}

const px = (value: number) => `${Math.round(value * 10) / 10}px`;
