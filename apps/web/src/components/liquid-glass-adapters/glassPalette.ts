/** The app theme colours a glass control paints beneath its glass, resolved for the canvas. */
export interface GlassPalette {
  readonly primary: string;
  readonly primaryForeground: string;
  readonly input: string;
  readonly background: string;
  readonly popover: string;
  readonly foreground: string;
  readonly destructive: string;
}

const VARIABLES = {
  primary: "--primary",
  primaryForeground: "--primary-foreground",
  input: "--input",
  background: "--background",
  popover: "--popover",
  foreground: "--foreground",
  destructive: "--destructive",
} as const satisfies Record<keyof GlassPalette, string>;

const THEME_ATTRIBUTES = ["class", "style", "data-theme", "data-theme-id"];

let epoch = 0;
let watching = false;
let probe: CanvasRenderingContext2D | null = null;
const cache = new WeakMap<Element, { epoch: number; palette: GlassPalette }>();

function watchTheme() {
  if (watching) return;
  watching = true;
  new MutationObserver(() => epoch++).observe(document.documentElement, {
    attributes: true,
    attributeFilter: THEME_ATTRIBUTES,
  });
}

/** A theme variable can be oklch() or color-mix(); a canvas probe turns it into a colour every context accepts. */
function resolveColor(css: string, fallback: string): string {
  probe = probe ?? document.createElement("canvas").getContext("2d");
  if (!probe || !CSS.supports("color", css)) return fallback;
  probe.fillStyle = css;
  return probe.fillStyle;
}

/** Cached per element until the root's theme attributes change. */
export function readGlassPalette(element: Element): GlassPalette {
  watchTheme();
  const cached = cache.get(element);
  if (cached?.epoch === epoch) return cached.palette;
  const style = getComputedStyle(element);
  const read = (name: string, fallback: string) =>
    resolveColor(style.getPropertyValue(name).trim(), fallback);
  const palette: GlassPalette = {
    primary: read(VARIABLES.primary, "#3291ff"),
    primaryForeground: read(VARIABLES.primaryForeground, "#ffffff"),
    input: read(VARIABLES.input, "#c6c5c9"),
    background: read(VARIABLES.background, "#ffffff"),
    popover: read(VARIABLES.popover, "#ffffff"),
    foreground: read(VARIABLES.foreground, "#1d1d1f"),
    destructive: read(VARIABLES.destructive, "#ef4444"),
  };
  cache.set(element, { epoch, palette });
  return palette;
}
