import type { ProviderOptionDescriptor } from "@t3tools/contracts";
import { DEFAULT_VARIANT_CHOICE_ID } from "@t3tools/shared/model";
import { ZapIcon } from "lucide-react";

import type { ComposerControlSize } from "./ComposerControl";

const GLYPH_HEIGHT_SM = 14;
const GLYPH_HEIGHT_XS = 12;
// Bars stop this far above the box's bottom, which puts their flat base on the text baseline.
const BASELINE_INSET = 2;

type SelectDescriptor = Extract<ProviderOptionDescriptor, { type: "select" }>;

// Older servers offer Ultracode as a level. It changes the workflow, so it keeps its name.
// Ultra and Persistent sit above the bar scale. Default leaves the level to the agent.
const NAMED_LEVELS = new Set([
  "ultracode",
  "default",
  DEFAULT_VARIANT_CHOICE_ID,
  "ultra",
  "persistent",
]);
const OFF_LEVELS = new Set(["off", "none"]);
// More bars than this no longer fit the glyph's height in whole pixels.
const MAX_BARS = 7;

/** Both the picker and the composer count ordinary levels from low to high, with Off at zero. */
export function effortBarScale(
  choices: ReadonlyArray<{ id: string }>,
  promptInjectedValues: ReadonlyArray<string> = [],
) {
  const listed = choices.filter(
    ({ id }) => !NAMED_LEVELS.has(id) && !promptInjectedValues.includes(id),
  );
  // ACP agents may list levels high to low; an off level last marks that order.
  const levels = OFF_LEVELS.has(listed.at(-1)?.id ?? "") ? listed.toReversed() : listed;
  const startsAtOff = OFF_LEVELS.has(levels[0]?.id ?? "");
  const count = startsAtOff ? levels.length - 1 : levels.length;
  return {
    count: Math.min(count, MAX_BARS),
    length: levels.length,
    filled(id: string) {
      const index = levels.findIndex((option) => option.id === id);
      if (index < 0) return count;
      return startsAtOff ? index : index + 1;
    },
  };
}

export function resolveEffortGlyph(descriptor: SelectDescriptor, current: string | null) {
  if (current === null) return null;
  const scale = effortBarScale(descriptor.options, descriptor.promptInjectedValues);
  if (scale.length < 2 || scale.length > MAX_BARS) return null;
  const special = NAMED_LEVELS.has(current) || descriptor.promptInjectedValues?.includes(current);
  const option = descriptor.options.find((option) => option.id === current);
  if (!option && !special) return null;
  const label = option?.label ?? current;
  return {
    count: scale.count,
    filled: scale.filled(current),
    special: special ? label : null,
    label,
  };
}

/** Bar heights that rise by one whole-pixel step, from about half height up to `maxBar`. */
function effortBarHeights(count: number, maxBar: number): number[] {
  // Rounding each bar separately mixes 1px and 2px steps, so round the step once.
  const step = Math.max(1, Math.round(maxBar / 2 / Math.max(count - 1, 1)));
  return Array.from({ length: count }, (_, index) => maxBar - (count - 1 - index) * step);
}

/**
 * Rising bars on whole pixels so they stay sharp on 1x displays. Color follows the text.
 * The box is centered like the icons beside it; the bars sit on the text baseline inside it.
 * A tone colors the filled bars instead.
 */
export function EffortGlyph(props: {
  count: number;
  filled: number;
  size?: ComposerControlSize;
  tone?: string | null;
}) {
  const height = props.size === "xs" ? GLYPH_HEIGHT_XS : GLYPH_HEIGHT_SM;
  const step = 4;
  const width = step * props.count - 2;
  const maxBar = height - BASELINE_INSET;
  return (
    <svg
      aria-hidden="true"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      // Inline size: the composer control CSS forces unsized SVGs to 16px.
      style={{ width, height }}
      className="shrink-0 text-current"
      data-composer-effort-glyph
      // Opts out of the control's negative icon margins, so the row's gaps stay true.
      data-composer-control-icon
    >
      {effortBarHeights(props.count, maxBar).map((barHeight, index) => {
        const x = index * step;
        return (
          <rect
            key={x}
            x={x}
            y={maxBar - barHeight}
            width={2}
            height={barHeight}
            fill={index < props.filled ? (props.tone ?? "currentColor") : "currentColor"}
            opacity={index < props.filled ? 1 : 0.4}
          />
        );
      })}
    </svg>
  );
}

/** One bolt for Fast. Ultrafast adds an outlined echo behind it, cut away by the surface color. */
export function FastBolt(props: { ultra: boolean }) {
  if (!props.ultra) {
    return (
      <ZapIcon aria-hidden="true" data-composer-control-icon className="size-3 fill-current" />
    );
  }
  return (
    <span aria-hidden="true" className="relative h-3 w-3.75 shrink-0">
      <ZapIcon className="absolute top-0 left-0.75 size-3" />
      <ZapIcon
        strokeWidth={4}
        className="absolute top-0 left-0 size-3 fill-current stroke-(--chat-composer-glass-surface) [paint-order:stroke]"
      />
    </span>
  );
}
