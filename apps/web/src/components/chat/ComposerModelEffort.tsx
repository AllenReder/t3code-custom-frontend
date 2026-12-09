import {
  buildTraitsTriggerDisplay,
  getDescriptorStringValue,
  isReasoningControl,
  selectableProviderOptionChoices,
} from "@t3tools/client-runtime/model-traits";
import type { ProviderOptionDescriptor, RuntimeMode } from "@t3tools/contracts";
import type { EffortDisplay } from "@t3tools/contracts/settings";
import { getProviderOptionCurrentLabel } from "@t3tools/shared/model";
import { msg, useGT, useMessages } from "gt-react";
import { ChevronRightIcon, ChevronUpIcon, WorkflowIcon } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useLayoutEffect, useRef, useState } from "react";

import { m, type MessageResolver } from "~/i18n/messages";
import { type Edges, edgesAt, FRAME_MS, trajectory } from "~/lib/edgeSpring";
import { cn } from "~/lib/utils";
import {
  Menu,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRadioItemIndicator,
  MenuTrigger,
} from "../ui/menu";
import { Switch } from "../ui/switch";
import type { ComposerControlSize } from "./ComposerControl";
import { ComposerPermissionsSection, type RuntimeModeOption } from "./ComposerFooterControls";
import { composerFloatingLayerProps, focusCheckedPermission } from "./composerEventScope";
import { EffortGlyph, FastBolt, resolveEffortGlyph } from "./EffortGlyph";
import {
  getTraitsSectionVisibility,
  type TraitsSelectionInput,
  ULTRATHINK_IN_BODY_NOTE,
  useTraitsSelection,
} from "./TraitsPicker";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

type SelectDescriptor = Extract<ProviderOptionDescriptor, { type: "select" }>;
type BooleanDescriptor = Extract<ProviderOptionDescriptor, { type: "boolean" }>;

/** Service tiers, Claude's Fast mode, and Ultracode sit in the footer, not the column. */
function splitSpeed(
  selects: ReadonlyArray<SelectDescriptor>,
  toggles: ReadonlyArray<BooleanDescriptor>,
) {
  const speedSelect = selects.find((descriptor) => descriptor.id === "serviceTier") ?? null;
  const fastToggle = toggles.find((descriptor) => descriptor.id === "fastMode") ?? null;
  const ultracodeToggle = toggles.find((descriptor) => descriptor.id === "ultracode") ?? null;
  return {
    speedSelect,
    fastToggle,
    ultracodeToggle,
    columnSelects: selects.filter((descriptor) => descriptor !== speedSelect),
    columnToggles: toggles.filter(
      (descriptor) => descriptor !== fastToggle && descriptor !== ultracodeToggle,
    ),
  };
}

type ColumnControl =
  | { kind: "select"; descriptor: SelectDescriptor }
  | { kind: "boolean"; descriptor: BooleanDescriptor };

/**
 * The column lists the model's reasoning levels under the header that names it. Other options,
 * such as an agent's session mode, sit below as one row each.
 */
function columnControls(
  selects: ReadonlyArray<SelectDescriptor>,
  toggles: ReadonlyArray<BooleanDescriptor>,
) {
  const { columnSelects, columnToggles } = splitSpeed(selects, toggles);
  const controls: ReadonlyArray<ColumnControl> = [
    ...columnSelects.map((descriptor) => ({ kind: "select" as const, descriptor })),
    ...columnToggles.map((descriptor) => ({ kind: "boolean" as const, descriptor })),
  ];
  const effort = controls.find((control) => isReasoningControl(control.descriptor)) ?? null;
  return { effort, others: controls.filter((control) => control !== effort) };
}

/**
 * What the model trigger shows after the model name: the effort word (or bars, per the
 * Appearance setting), a bolt for Fast, a workflow icon for Ultracode, and other traits such as a
 * context window.
 */
export function describeComposerEffort(
  traits: TraitsSelectionInput | null,
  effortDisplay: EffortDisplay,
  size: ComposerControlSize,
  resolve: MessageResolver = m,
): { suffix: ReactNode; detail: string | null } {
  if (!traits) return { suffix: null, detail: null };
  const visibility = getTraitsSectionVisibility({ ...traits, resolve });
  if (!visibility.hasAnyControls) return { suffix: null, detail: null };
  const modelSelection =
    traits.instanceId && traits.model
      ? { instanceId: traits.instanceId, model: traits.model, options: traits.modelOptions ?? [] }
      : null;
  const primary = visibility.primarySelectDescriptor;
  const display = buildTraitsTriggerDisplay(
    {
      descriptors: visibility.descriptors,
      primarySelectDescriptorId: primary?.id ?? null,
      ultrathinkPromptControlled: visibility.ultrathinkPromptControlled,
      modelSelection,
      reportedModelSelection: traits.reportedModelSelection,
    },
    resolve,
  );
  // The same reasoning control the column lists, wherever the agent put it among its options.
  const reasoning =
    columnControls(visibility.selectDescriptors, visibility.booleanDescriptors).effort
      ?.descriptor ?? null;
  const ultrathink = visibility.ultrathinkPromptControlled && reasoning === primary;
  const level =
    reasoning?.type !== "select"
      ? null
      : ultrathink
        ? "ultrathink"
        : getDescriptorStringValue(reasoning, modelSelection, traits.reportedModelSelection);
  const glyph = reasoning?.type === "select" ? resolveEffortGlyph(reasoning, level) : null;
  const spectrum = level === "ultra" || level === "ultrathink";
  const tone = level ? (EFFORT_TONES[level] ?? null) : null;
  const toneStyle = tone ? { color: tone } : undefined;
  // Workflow levels such as Ultracode always show their name; the setting names every level.
  const word = glyph
    ? (glyph.special ?? (effortDisplay === "label" ? glyph.label : null))
    : !reasoning
      ? null
      : reasoning.type === "boolean"
        ? reasoning.currentValue === true
          ? resolve(msg`${{ option: reasoning.label }} On`)
          : resolve(msg`${{ option: reasoning.label }} Off`)
        : ultrathink
          ? "Ultrathink"
          : (getProviderOptionCurrentLabel(
              reasoning,
              modelSelection,
              traits.reportedModelSelection,
            ) ?? (reasoning.id === "thinking" ? reasoning.label : null));
  const fast = display.speedLabel === "Fast" || display.speedLabel === "Ultrafast";
  // Agent options such as modes live in the picker; the trigger adds only the context window.
  const contextWindow =
    visibility.contextWindowDescriptor &&
    getProviderOptionCurrentLabel(
      visibility.contextWindowDescriptor,
      modelSelection,
      traits.reportedModelSelection,
    );
  if (!word && !glyph && !fast && !display.ultracode && !contextWindow)
    return { suffix: null, detail: display.label };
  return {
    detail: display.label,
    suffix: (
      <span
        className={cn(
          "flex shrink-0 items-center gap-1.5 text-muted-foreground group-hover/model-trigger:text-foreground group-data-pressed/model-trigger:text-foreground group-data-popup-open/model-trigger:text-foreground",
          // A word space after the model name: the regular trigger's gap is wider than one.
          size === "sm" && "-ms-0.5",
        )}
      >
        {word || glyph ? (
          <span data-effort-mark className="relative flex min-w-0 items-center">
            {word ? (
              <span
                data-composer-control-label
                className={cn("max-w-24 truncate", spectrum && SPECTRUM_TEXT)}
                style={toneStyle}
              >
                {word}
              </span>
            ) : glyph ? (
              <EffortGlyph count={glyph.count} filled={glyph.filled} size={size} tone={tone} />
            ) : null}
            <span
              aria-hidden="true"
              data-effort-nudge
              className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 rounded-md bg-popover px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap opacity-0 shadow-md/5 ring-1 ring-border"
            >
              {/* Drawn from an attribute so the resting chip carries no hidden text. */}
              <span
                data-label={glyph?.label ?? word}
                className={cn("after:content-[attr(data-label)]", spectrum && SPECTRUM_TEXT)}
                style={toneStyle}
              />
            </span>
          </span>
        ) : null}
        {fast ? <FastBolt ultra={display.speedLabel === "Ultrafast"} /> : null}
        {display.ultracode ? (
          <WorkflowIcon aria-hidden="true" data-composer-control-icon className="size-3" />
        ) : null}
        {contextWindow ? (
          <span
            // A label, so icon-only footers drop it; compacted rows drop it before the model.
            data-composer-control-label
            data-composer-secondary-trait
            className="max-w-24 truncate text-xs"
          >
            {contextWindow}
          </span>
        ) : null}
      </span>
    ),
  };
}

const SPECTRUM_TEXT = "effort-spectrum bg-clip-text text-transparent";

/**
 * Pops the trigger's level mark and names the new level above it. Shortcut steps change the
 * level with the picker closed, so this is the only sign of which level they landed on.
 */
export function nudgeEffortMark(scope: ParentNode | null | undefined) {
  const mark = Array.from(scope?.querySelectorAll<HTMLElement>("[data-effort-mark]") ?? []).find(
    (element) =>
      !element.closest("[inert]") && element.checkVisibility({ visibilityProperty: true }),
  );
  if (!mark) return;
  for (const animation of mark.getAnimations({ subtree: true })) animation.cancel();
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!still) {
    mark.animate([{ scale: 1 }, { scale: 1.3 }, { scale: 1 }], {
      duration: 360,
      easing: "cubic-bezier(0.34, 1.5, 0.64, 1)",
    });
  }
  const lift = still ? "0px" : "3px";
  mark.querySelector("[data-effort-nudge]")?.animate(
    [
      { opacity: 0, translate: `-50% ${lift}` },
      { opacity: 1, translate: "-50% 0px", offset: 0.12 },
      { opacity: 1, translate: "-50% 0px", offset: 0.75 },
      { opacity: 0, translate: "-50% 0px" },
    ],
    { duration: 1300, easing: "ease-out" },
  );
}

const BAND_ROW =
  "flex h-8 w-full shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm text-foreground outline-none hover:bg-foreground/[0.09] focus-visible:bg-foreground/[0.09] disabled:cursor-not-allowed disabled:opacity-64";

/** Up and Down walk the band's rows; Up from the first row is left to the picker's search. */
function moveBetweenRows(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  // An option's side menu is a React child here, but it moves through its own items.
  if (!event.currentTarget.contains(event.target as Node)) return;
  const rows = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>("[data-effort-row]:not(:disabled)"),
  );
  const index = rows.findIndex((row) => row === document.activeElement);
  const next = rows[index + (event.key === "ArrowDown" ? 1 : -1)];
  if (!next) return;
  event.preventDefault();
  event.stopPropagation();
  next.focus();
}

type TraitsSelection = ReturnType<typeof useTraitsSelection>;

/** Level colors by id; a level outside this list stays neutral, and Ultra takes the spectrum. */
const EFFORT_TONES: Readonly<Record<string, string>> = {
  minimal: "var(--effort-low)",
  low: "var(--effort-low)",
  medium: "var(--effort-medium)",
  high: "var(--effort-high)",
  xhigh: "var(--effort-xhigh)",
  max: "var(--effort-max)",
};
const SHORT_LEVEL_LABELS: Readonly<Record<string, string>> = {
  minimal: "Min",
  medium: "Med",
  xhigh: "XHigh",
};
const LEVEL_BARS = 5;
// Past this many levels the signal bars no longer fit beside each name.
const MAX_LEVELS_WITH_BARS = 6;
const OFF_LEVEL_IDS = new Set(["off", "none"]);

/** Signal bars: as many filled as the level's rank, in its color when it is the selected one. */
function LevelBars(props: { filled: number; tone: string | null; spectrum: boolean }) {
  return (
    <span aria-hidden="true" className="flex h-2.5 shrink-0 items-end gap-px">
      {Array.from({ length: LEVEL_BARS }, (_, bar) => {
        const filled = bar < props.filled;
        return (
          <span
            key={bar}
            className={cn(
              "w-0.5 rounded-full",
              filled
                ? props.spectrum
                  ? "effort-spectrum"
                  : "bg-current"
                : "bg-current opacity-25",
            )}
            style={{
              height: `${40 + bar * 15}%`,
              ...(filled && props.tone ? { backgroundColor: props.tone } : {}),
              ...(filled && props.spectrum
                ? {
                    backgroundSize: `${LEVEL_BARS * 100}% 100%`,
                    backgroundPosition: `${(bar / (LEVEL_BARS - 1)) * 100}% 0`,
                  }
                : {}),
            }}
          />
        );
      })}
    </span>
  );
}

/**
 * The model's reasoning levels as a segmented track with a pill that slides between them. The pill
 * follows a drag and snaps to the nearest level on release; a click jumps to a level. Left and Right
 * step, Home and End jump to the ends, and a typed letter finds a level by its name.
 */
function EffortSlider(props: {
  descriptor: SelectDescriptor;
  traits: TraitsSelection;
  locked: boolean;
}) {
  const gt = useGT();
  const messages = useMessages();
  const { descriptor, traits, locked } = props;
  const choices = selectableProviderOptionChoices(descriptor);
  const value = traits.selectValue(descriptor);
  // An "Ultrathink:" prefix selects a level the slider does not offer.
  const index = choices.findIndex((choice) => choice.id === value);
  const current = choices[index];
  const count = choices.length;
  const last = count - 1;
  // A drag moves the pill continuously; the level changes when it is released.
  const [dragPosition, setDragPosition] = useState<number | null>(null);
  const pointerStart = useRef<number | null>(null);
  const releasedAt = useRef<number | null>(null);
  const shown = dragPosition !== null ? Math.round(dragPosition) : index;
  const startsAtOff = OFF_LEVEL_IDS.has(choices[0]?.id ?? "");
  const withBars = count <= MAX_LEVELS_WITH_BARS;
  const pick = (next: number) => {
    const choice = choices[Math.min(last, Math.max(0, next))];
    if (choice && choice.id !== value) traits.changeSelect(descriptor, choice.id);
  };
  const positionAt = (element: HTMLElement, clientX: number) => {
    const track = element.getBoundingClientRect();
    const cell = (track.width - 4) / count;
    return cell > 0 ? Math.min(last, Math.max(0, (clientX - track.left - 2) / cell - 0.5)) : 0;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (locked || event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing)
      return;
    let next: number | null = null;
    if (event.key === "ArrowLeft") next = Math.max(0, index - 1);
    else if (event.key === "ArrowRight") next = Math.min(last, index + 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else if (event.key.length === 1 && event.key.trim() !== "") {
      const key = event.key.toLowerCase();
      const found = [...choices.slice(index + 1), ...choices.slice(0, index + 1)].find((choice) =>
        choice.label.toLowerCase().startsWith(key),
      );
      next = found ? choices.indexOf(found) : null;
    }
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    pick(next);
  };
  const endDrag = () => {
    pointerStart.current = null;
    if (dragPosition === null) return;
    releasedAt.current = dragPosition;
    pick(Math.round(dragPosition));
    setDragPosition(null);
  };
  const valueLabel = current?.label ?? traits.currentLabel(descriptor) ?? "";
  const pillPosition = dragPosition ?? index;
  const pillRef = useRef<HTMLSpanElement>(null);
  // Where the pill rests, in cells, and the glide carrying it there.
  const pillGlide = useRef<{
    index: number;
    count: number;
    motion: { animation: Animation; frames: Edges[] } | null;
  } | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Springs the pill's two edges on the compositor when the level changes; render only sets where it rests.
  useLayoutEffect(() => {
    const pill = pillRef.current;
    const placed = pillGlide.current;
    const running = placed?.motion?.animation.playState === "running" ? placed.motion : null;
    if (!pill || dragPosition !== null || index < 0) {
      placed?.motion?.animation.cancel();
      pillGlide.current = null;
      return;
    }
    const released = releasedAt.current;
    releasedAt.current = null;
    // Positions are in cells: translateX percentages are of the pill, which is one cell wide.
    let from: Edges | null = null;
    if (released !== null) {
      from = { start: released, end: released + 1, startVelocity: 0, endVelocity: 0 };
    } else if (running && placed?.count === count) {
      from = edgesAt(running.frames, Number(running.animation.currentTime ?? 0));
    } else if (placed) {
      const scale = count / placed.count;
      from = {
        start: placed.index * scale,
        end: (placed.index + 1) * scale,
        startVelocity: 0,
        endVelocity: 0,
      };
    }
    placed?.motion?.animation.cancel();
    const next: NonNullable<typeof pillGlide.current> = { index, count, motion: null };
    pillGlide.current = next;
    const still = pill.ownerDocument.defaultView?.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (!from || still || (from.start === index && from.end === index + 1)) return;
    const frames = trajectory(from, index, index + 1, 0.002);
    const animation = pill.animate(
      frames.map((frame) => ({
        transform: `translateX(${frame.start * 100}%) scaleX(${Math.max(0.01, frame.end - frame.start)})`,
      })),
      { duration: (frames.length - 1) * FRAME_MS, easing: "linear" },
    );
    next.motion = { animation, frames };
  }, [index, count, dragPosition, pillRef, pillGlide, releasedAt]);
  const levelsKey = choices.map((choice) => choice.id).join(" ");
  const trackRef = useRef<HTMLDivElement>(null);
  const lastLayout = useRef<{ key: string; centers: Map<string, number> } | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- A model pick re-lays the track's cells in one frame; this measures them before paint and animates kept levels from where they stood.
  useLayoutEffect(() => {
    const track = trackRef.current;
    const width = track?.clientWidth ?? 0;
    if (!track || width === 0) {
      lastLayout.current = null;
      return;
    }
    const cells = Array.from(track.querySelectorAll<HTMLElement>("[data-level-id]"));
    const centers = new Map(
      cells.map((cell) => [
        cell.dataset.levelId ?? "",
        (cell.offsetLeft + cell.offsetWidth / 2) / width,
      ]),
    );
    const before = lastLayout.current;
    lastLayout.current = { key: levelsKey, centers };
    if (!before || before.key === levelsKey) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const cell of cells) {
      const from = before.centers.get(cell.dataset.levelId ?? "");
      const to = centers.get(cell.dataset.levelId ?? "") ?? 0;
      cell.animate(
        from === undefined
          ? [
              { opacity: 0, scale: 0.6 },
              { opacity: 1, scale: 1 },
            ]
          : [{ translate: `${(from - to) * width}px 0` }, { translate: "0 0" }],
        { duration: 500, easing: "cubic-bezier(0.34, 1.5, 0.64, 1)" },
      );
    }
  }, [levelsKey, trackRef, lastLayout]);
  return (
    <div className="px-2 pt-1 pb-1.5">
      <div className="flex h-7 items-center gap-2 text-sm">
        <span className="min-w-0 flex-1 truncate">{descriptor.label}</span>
        <span className="max-w-[60%] truncate text-muted-foreground">{valueLabel}</span>
        {current?.isDefault ? (
          <span className="text-muted-foreground/70 text-xs">
            {gt({ context: "marks the default option" })`Default`}
          </span>
        ) : null}
      </div>
      {locked ? (
        <div className="pb-1 text-muted-foreground/80 text-xs">
          {messages(ULTRATHINK_IN_BODY_NOTE)}
        </div>
      ) : null}
      {last > 0 ? (
        <div
          ref={trackRef}
          role="slider"
          tabIndex={locked ? -1 : 0}
          aria-label={descriptor.label}
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={Math.max(0, index)}
          aria-valuetext={valueLabel}
          aria-disabled={locked || undefined}
          data-effort-row
          // Focus lands here after a model pick and on the effort shortcut.
          data-effort-level={locked ? undefined : valueLabel}
          data-dragging={dragPosition !== null || undefined}
          className={cn(
            "group/slider relative grid h-8.5 touch-none rounded-full bg-foreground/[0.06] p-0.5 outline-none select-none",
            locked
              ? "cursor-not-allowed opacity-64"
              : "cursor-pointer data-dragging:cursor-grabbing",
          )}
          style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
          onKeyDown={onKeyDown}
          onPointerDown={(event) => {
            if (locked || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            pointerStart.current = event.clientX;
            pick(Math.round(positionAt(event.currentTarget, event.clientX)));
          }}
          onPointerMove={(event) => {
            const start = pointerStart.current;
            if (start === null) return;
            // A click that wobbles a pixel or two should not count as a drag.
            if (dragPosition === null && Math.abs(event.clientX - start) < 3) return;
            setDragPosition(positionAt(event.currentTarget, event.clientX));
          }}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {index >= 0 || dragPosition !== null ? (
            <span
              ref={pillRef}
              aria-hidden="true"
              className="absolute top-0.5 bottom-0.5 left-0.5 origin-left rounded-full bg-background shadow-sm/5 ring-1 ring-black/5 group-focus-visible/slider:ring-2 group-focus-visible/slider:ring-ring group-focus-visible/slider:ring-inset dark:bg-foreground/15 dark:ring-white/10"
              style={{
                width: `calc((100% - 4px) / ${count})`,
                transform: `translateX(${pillPosition * 100}%)`,
              }}
            />
          ) : null}
          {choices.map((choice, stop) => {
            const selected = stop === shown;
            const ultra = choice.id === "ultra";
            return (
              <span
                key={choice.id}
                aria-hidden="true"
                data-level-id={choice.id}
                className={cn(
                  "relative flex min-w-0 items-center justify-center gap-0.75 px-0.5 text-xs transition-colors",
                  selected ? "font-semibold text-foreground" : "text-muted-foreground",
                )}
              >
                {withBars ? (
                  <LevelBars
                    filled={Math.min(LEVEL_BARS, startsAtOff ? stop : stop + 1)}
                    tone={selected && !ultra ? (EFFORT_TONES[choice.id] ?? null) : null}
                    spectrum={selected && ultra}
                  />
                ) : null}
                <span
                  className={cn(
                    "truncate",
                    selected && ultra && "effort-spectrum bg-clip-text text-transparent",
                  )}
                >
                  {SHORT_LEVEL_LABELS[choice.id] ?? choice.label}
                </span>
              </span>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/**
 * One select besides reasoning, such as an agent's session mode. It names the current choice and
 * opens the rest beside the band.
 */
function OptionMenuRow(props: { descriptor: SelectDescriptor; traits: TraitsSelection }) {
  const gt = useGT();
  const { descriptor, traits } = props;
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const choices = selectableProviderOptionChoices(descriptor);
  const value = traits.selectValue(descriptor);
  const current = choices.find((choice) => choice.id === value)?.label ?? "";
  return (
    <Menu
      open={open}
      // A modal menu would cover the picker, so the next click there would only close it.
      modal={false}
      onOpenChange={setOpen}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) return;
        const checked = popupRef.current?.querySelector<HTMLElement>(
          '[role="menuitemradio"][aria-checked="true"]',
        );
        checked?.focus({ preventScroll: true });
        checked?.scrollIntoView({ block: "nearest" });
      }}
    >
      {/* No hover opening: an opened menu takes focus, which would steal typing from search. */}
      <MenuTrigger
        render={
          <button
            ref={triggerRef}
            type="button"
            data-effort-row
            aria-label={`${descriptor.label}: ${current}`}
            className={cn(BAND_ROW, "data-popup-open:bg-foreground/[0.09]")}
            onKeyDown={(event) => {
              if (event.key !== "ArrowRight") return;
              event.preventDefault();
              event.stopPropagation();
              setOpen(true);
            }}
          />
        }
      >
        <span className="min-w-0 flex-1 truncate">{descriptor.label}</span>
        <span className="max-w-[60%] truncate text-muted-foreground">{current}</span>
        <ChevronRightIcon
          aria-hidden="true"
          className="-me-1 size-3.5 shrink-0 text-muted-foreground"
        />
      </MenuTrigger>
      <MenuPopup
        ref={popupRef}
        side="right"
        align="end"
        sideOffset={6}
        // A full-width popup on phones leaves no room beside it, so fall below or above.
        collisionAvoidance={{ fallbackAxisSide: "end" }}
        className="max-w-72"
        data-model-picker-option-menu
        {...composerFloatingLayerProps}
        onBlur={(event) => {
          // Base UI skips focus-out dismissal when a shortcut moves focus programmatically.
          // Check the positioner, not the popup, so Tab through its focus guards still works.
          const container = event.currentTarget.parentElement ?? event.currentTarget;
          if (
            event.relatedTarget instanceof Node &&
            !container.contains(event.relatedTarget) &&
            !triggerRef.current?.contains(event.relatedTarget)
          ) {
            setOpen(false);
          }
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft") return;
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
        }}
      >
        <MenuRadioGroup
          aria-label={descriptor.label}
          value={value}
          onValueChange={(next: string) => {
            if (next !== value) traits.changeSelect(descriptor, next);
          }}
        >
          {choices.map((choice) => (
            <MenuRadioItem key={choice.id} value={choice.id} closeOnClick>
              <span className="flex items-center gap-3">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate">{choice.label}</span>
                  {choice.description ? (
                    <span className="line-clamp-2 text-muted-foreground text-xs">
                      {choice.description}
                    </span>
                  ) : null}
                </span>
                {choice.isDefault ? (
                  <span className="text-muted-foreground/70 text-xs">
                    {gt({ context: "marks the default option" })`Default`}
                  </span>
                ) : null}
                <MenuRadioItemIndicator />
              </span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}

/** A two-state option toggles in place; a menu would add a click for nothing. */
function OptionSwitchRow(props: {
  descriptor: BooleanDescriptor;
  traits: TraitsSelection;
  /** A two-state reasoning control, such as Thinking, takes focus after a model pick. */
  effort?: boolean;
}) {
  const { descriptor, traits } = props;
  const checked = descriptor.currentValue === true;
  return (
    <label className={cn(BAND_ROW, "has-focus-visible:bg-foreground/[0.09]")}>
      <span className="min-w-0 flex-1 truncate">{descriptor.label}</span>
      <Switch
        size="sm"
        checked={checked}
        onCheckedChange={(next) => traits.changeBoolean(descriptor.id, next)}
        aria-label={descriptor.label}
        data-effort-row
        data-effort-level={props.effort ? descriptor.label : undefined}
      />
    </label>
  );
}

function EffortBand(props: { traits: TraitsSelectionInput }) {
  const traits = useTraitsSelection(props.traits);
  const { effort, others } = columnControls(traits.selectDescriptors, traits.booleanDescriptors);
  if (traits.modelIsUnavailable) {
    const values = traits.descriptors.flatMap((descriptor) => {
      const value = traits.currentLabel(descriptor);
      return value ? [{ id: descriptor.id, label: descriptor.label, value }] : [];
    });
    if (values.length === 0) return null;
    return (
      <div className="flex flex-col px-1.5 py-1">
        {values.map((row) => (
          <div key={row.id} className="flex h-8 items-center gap-2 px-2 text-sm">
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{row.label}</span>
            <span className="max-w-[60%] truncate text-muted-foreground/80">{row.value}</span>
          </div>
        ))}
      </div>
    );
  }
  if (!effort && others.length === 0) return null;
  // Ultrathink in the prompt locks the levels.
  const locked =
    effort?.descriptor.id === traits.primarySelectDescriptor?.id && traits.ultrathinkInBodyText;
  return (
    <div
      className="flex flex-col gap-0.5 px-1.5 py-1"
      // Capture, so Up and Down on an option row move rows instead of opening its menu.
      onKeyDownCapture={moveBetweenRows}
    >
      {effort?.kind === "select" ? (
        <EffortSlider descriptor={effort.descriptor} traits={traits} locked={locked} />
      ) : effort ? (
        <OptionSwitchRow descriptor={effort.descriptor} traits={traits} effort />
      ) : null}
      {others.map((control) =>
        control.kind === "boolean" ? (
          <OptionSwitchRow
            key={control.descriptor.id}
            descriptor={control.descriptor}
            traits={traits}
          />
        ) : (
          <OptionMenuRow
            key={control.descriptor.id}
            descriptor={control.descriptor}
            traits={traits}
          />
        ),
      )}
    </div>
  );
}

/**
 * The model picker's effort controls, docked under the list: the selected model's reasoning
 * slider and its other options. Renders nothing for a model without any.
 */
export function ComposerEffortColumn(props: { traits: TraitsSelectionInput | null }) {
  return props.traits ? <EffortBand traits={props.traits} /> : null;
}

const FOOTER_SEGMENT =
  "flex h-6 cursor-pointer items-center justify-center gap-1 px-2 text-muted-foreground text-xs outline-none first:rounded-l-md last:rounded-r-md hover:text-foreground data-checked:bg-input/72 data-checked:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset forced-colors:data-checked:outline-2 forced-colors:data-checked:outline-solid forced-colors:data-checked:-outline-offset-2 forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-dashed forced-colors:focus-visible:-outline-offset-2 forced-colors:data-checked:focus-visible:outline-4 forced-colors:data-checked:focus-visible:outline-double forced-colors:data-checked:focus-visible:-outline-offset-4";

function SpeedSegment(props: {
  checked: boolean;
  label: string;
  /** The untranslated speed name that picks the bolt, when `label` is translated. */
  speed?: string;
  description?: string | undefined;
  onPick: () => void;
}) {
  const speed = props.speed ?? props.label;
  const buttonProps = {
    type: "button",
    role: "radio",
    "aria-checked": props.checked,
    "data-checked": props.checked || undefined,
    className: FOOTER_SEGMENT,
    onClick: props.onPick,
  } as const;
  const content = (
    <>
      {speed === "Fast" || speed === "Ultrafast" ? (
        <FastBolt ultra={speed === "Ultrafast"} />
      ) : null}
      {props.label}
    </>
  );
  if (!props.description) return <button {...buttonProps}>{content}</button>;
  return (
    <SharedTooltipTrigger render={<button {...buttonProps} />} label={props.description}>
      {content}
    </SharedTooltipTrigger>
  );
}

function SpeedControl(props: { traits: TraitsSelectionInput }) {
  const gt = useGT();
  const traits = useTraitsSelection(props.traits);
  const { speedSelect, fastToggle } = splitSpeed(
    traits.selectDescriptors,
    traits.booleanDescriptors,
  );
  if (traits.modelIsUnavailable || (!speedSelect && !fastToggle)) return null;
  return (
    <div
      role="radiogroup"
      aria-label={speedSelect?.label ?? fastToggle?.label}
      className="flex rounded-lg bg-input/40 p-0.5"
    >
      {speedSelect
        ? selectableProviderOptionChoices(speedSelect).map((option) => (
            <SpeedSegment
              key={option.id}
              checked={option.id === traits.selectValue(speedSelect)}
              label={option.label}
              description={option.description}
              onPick={() => traits.changeSelect(speedSelect, option.id)}
            />
          ))
        : fastToggle
          ? ([false, true] as const).map((value) => (
              <SpeedSegment
                key={String(value)}
                checked={(fastToggle.currentValue === true) === value}
                speed={value ? "Fast" : "Standard"}
                label={
                  value
                    ? gt({ context: "response speed" })`Fast`
                    : gt({ context: "response speed" })`Standard`
                }
                onPick={() => traits.changeBoolean(fastToggle.id, value)}
              />
            ))
          : null}
    </div>
  );
}

function UltracodeControl(props: { traits: TraitsSelectionInput }) {
  const traits = useTraitsSelection(props.traits);
  const { ultracodeToggle } = splitSpeed(traits.selectDescriptors, traits.booleanDescriptors);
  if (traits.modelIsUnavailable || !ultracodeToggle) return null;
  const on = ultracodeToggle.currentValue === true;
  return (
    <div className="flex rounded-lg bg-input/40 p-0.5">
      <button
        type="button"
        aria-pressed={on}
        data-checked={on || undefined}
        className={FOOTER_SEGMENT}
        onClick={() => traits.changeBoolean(ultracodeToggle.id, !on)}
      >
        <WorkflowIcon aria-hidden="true" className="size-3" />
        {ultracodeToggle.label}
      </button>
    </div>
  );
}

/** Permissions change rarely, so the footer names the mode and nests the choice in a menu. */
function PermissionsMenu(props: {
  runtimeMode: RuntimeMode;
  options: ReadonlyArray<RuntimeModeOption>;
  onChange: (mode: RuntimeMode) => void;
}) {
  const gt = useGT();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const current = props.options.find((option) => option.mode === props.runtimeMode);
  if (!current) return null;
  const CurrentIcon = current.icon;
  return (
    <Menu
      open={menuOpen}
      onOpenChange={setMenuOpen}
      onOpenChangeComplete={(open) => {
        if (open) focusCheckedPermission(triggerRef.current);
      }}
    >
      <MenuTrigger
        render={
          <button
            ref={triggerRef}
            type="button"
            data-composer-permissions-trigger
            aria-label={gt`Permissions: ${{ mode: current.label }}`}
            className="ms-auto flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-muted-foreground text-xs outline-none hover:bg-foreground/[0.09] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-popup-open:bg-foreground/[0.09] data-popup-open:text-foreground"
          />
        }
      >
        <CurrentIcon aria-hidden="true" className="size-3.5" />
        {current.label}
        <ChevronUpIcon aria-hidden="true" className="size-3" />
      </MenuTrigger>
      <MenuPopup
        side="top"
        align="end"
        {...composerFloatingLayerProps}
        onBlur={(event) => {
          // Base UI skips focus-out dismissal when focus returns to the pre-open trigger.
          if (
            event.relatedTarget instanceof Node &&
            !event.currentTarget.contains(event.relatedTarget) &&
            !triggerRef.current?.contains(event.relatedTarget)
          ) {
            setMenuOpen(false);
          }
        }}
        onKeyDown={(event) => {
          const modified = event.shiftKey || event.altKey || event.ctrlKey || event.metaKey;
          if (event.key !== "Tab" || modified) return;
          // Tab past the last footer item hits the popover's guard and focuses its trigger.
          event.preventDefault();
          setMenuOpen(false);
          triggerRef.current?.focus();
        }}
      >
        <ComposerPermissionsSection
          runtimeMode={props.runtimeMode}
          runtimeModeOptions={props.options}
          onRuntimeModeChange={props.onChange}
        />
      </MenuPopup>
    </Menu>
  );
}

/** The model picker's footer: speed stays one click away, permissions sit one menu deeper. */
export function ComposerPickerFooter(props: {
  traits: TraitsSelectionInput | null;
  runtimeMode: RuntimeMode;
  runtimeModeOptions: ReadonlyArray<RuntimeModeOption>;
  onRuntimeModeChange: (mode: RuntimeMode) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border/70 bg-muted/40 px-3 py-2">
      {props.traits ? <SpeedControl traits={props.traits} /> : null}
      {props.traits ? <UltracodeControl traits={props.traits} /> : null}
      <PermissionsMenu
        runtimeMode={props.runtimeMode}
        options={props.runtimeModeOptions}
        onChange={props.onRuntimeModeChange}
      />
    </div>
  );
}
