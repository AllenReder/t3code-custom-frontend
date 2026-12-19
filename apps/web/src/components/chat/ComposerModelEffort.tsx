import {
  buildTraitsTriggerDisplay,
  getDescriptorStringValue,
  isReasoningControl,
  selectableProviderOptionChoices,
  serviceTierSpeed,
} from "@t3tools/client-runtime/model-traits";
import type { ProviderOptionDescriptor, RuntimeMode } from "@t3tools/contracts";
import type { EffortDisplay } from "@t3tools/contracts/settings";
import { getProviderOptionCurrentLabel } from "@t3tools/shared/model";
import { mSource, msg, useGT, useMessages } from "gt-react";
import { ChevronUpIcon, WorkflowIcon } from "lucide-react";
import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useId,
  useRef,
  useState,
} from "react";

import type { MessageResolver } from "~/i18n/messages";
import { isElementOfAnyWindow } from "~/lib/ownerWindow";
import { cn } from "~/lib/utils";
import {
  Menu,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRadioItemIndicator,
  MenuTrigger,
} from "../ui/menu";
import type { ComposerControlSize } from "./ComposerControl";
import { ComposerPermissionsSection, type RuntimeModeOption } from "./ComposerFooterControls";
import { composerFloatingLayerProps, focusCheckedPermission } from "./composerEventScope";
import { effortBarScale, EffortGlyph, FastBolt, resolveEffortGlyph } from "./EffortGlyph";
import {
  getTraitsSectionVisibility,
  type TraitsSelectionInput,
  ULTRATHINK_IN_BODY_NOTE,
  useTraitsSelection,
} from "./TraitsPicker";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { getGlassEngine } from "../liquid-glass/engine";
import { GlassCard } from "../liquid-glass/glass-card";
import { followGlass } from "../liquid-glass/glass-layer";
import { GlassLens } from "../liquid-glass/glass-lens";
import { GlassPopupText } from "../liquid-glass/glass-popup";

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
  resolve: MessageResolver = mSource,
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
  // Agent options such as modes live in the picker; the trigger adds only the context window.
  const contextWindow =
    visibility.contextWindowDescriptor &&
    getProviderOptionCurrentLabel(
      visibility.contextWindowDescriptor,
      modelSelection,
      traits.reportedModelSelection,
    );
  if (!word && !glyph && !display.speedIcon && !display.ultracode && !contextWindow)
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
          <span
            data-effort-mark
            // Its colour tints the rim of a liquid glass trigger.
            data-glass-tint=""
            className="relative flex min-w-0 items-center"
          >
            {level === "persistent" ? (
              <PersistentGlyph selected />
            ) : word ? (
              <span
                data-composer-control-label
                data-glass-char={spectrum ? "" : undefined}
                className={cn("max-w-24 truncate", spectrum && SPECTRUM_TEXT)}
                style={toneStyle}
              >
                {spectrum ? word : <GlassPopupText>{word}</GlassPopupText>}
              </span>
            ) : glyph ? (
              <EffortGlyph count={glyph.count} filled={glyph.filled} size={size} tone={tone} />
            ) : null}
            <EffortNudge label={glyph?.label ?? word} spectrum={spectrum} style={toneStyle} />
          </span>
        ) : null}
        {display.speedIcon ? <FastBolt ultra={display.speedIcon === "ultrafast"} /> : null}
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
            <GlassPopupText>{contextWindow}</GlassPopupText>
          </span>
        ) : null}
      </span>
    ),
  };
}

const SPECTRUM_TEXT = "effort-spectrum bg-clip-text text-transparent";
const EFFORT_NUDGE_EVENT = "effort-nudge";

/**
 * The level's name above the mark, as a glass tip. The glass mounts only while the nudge plays,
 * so a resting chip keeps no canvas sampling the page.
 */
function EffortNudge(props: {
  label: string | null | undefined;
  spectrum: boolean;
  style: CSSProperties | undefined;
}) {
  const [shown, setShown] = useState(false);
  const listen = (element: HTMLSpanElement) => {
    const onNudge = (event: Event) => {
      setShown(true);
      // Every nudge scales and lifts the tip, so the glass is followed each time, not only on mount.
      followGlass(element);
      if (event instanceof CustomEvent && event.detail instanceof Animation) {
        // A newer nudge cancels this one and keeps the tip up for its own run.
        event.detail.finished.then(
          () => setShown(false),
          () => {},
        );
      }
    };
    element.addEventListener(EFFORT_NUDGE_EVENT, onNudge);
    return () => element.removeEventListener(EFFORT_NUDGE_EVENT, onNudge);
  };
  return (
    <span
      ref={listen}
      aria-hidden="true"
      data-effort-nudge
      data-glass-scaled
      className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 opacity-0"
    >
      {shown ? (
        // The app's tooltip look: rounded-2xl is over half the tip's height, so it draws as a capsule.
        <GlassCard live className="rounded-2xl px-2.5 py-1 text-xs font-semibold whitespace-nowrap">
          {/* Drawn from an attribute so the trigger carries no hidden text. */}
          <span
            data-label={props.label}
            className={cn("after:content-[attr(data-label)]", props.spectrum && SPECTRUM_TEXT)}
            style={props.style}
          />
        </GlassCard>
      ) : null}
    </span>
  );
}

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
  const still = (mark.ownerDocument.defaultView ?? window).matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  if (!still) {
    mark.animate([{ scale: 1 }, { scale: 1.3 }, { scale: 1 }], {
      duration: 360,
      easing: "cubic-bezier(0.34, 1.5, 0.64, 1)",
    });
  }
  const nudge = mark.querySelector("[data-effort-nudge]");
  if (!nudge) return;
  const lift = still ? "0px" : "3px";
  const animation = nudge.animate(
    [
      { opacity: 0, translate: `-50% ${lift}` },
      { opacity: 1, translate: "-50% 0px", offset: 0.12 },
      { opacity: 1, translate: "-50% 0px", offset: 0.75 },
      { opacity: 0, translate: "-50% 0px" },
    ],
    { duration: 1300, easing: "ease-out" },
  );
  nudge.dispatchEvent(new CustomEvent(EFFORT_NUDGE_EVENT, { detail: animation }));
}

/** Presses a chip in and lets it spring back, so a toggle answers the click it took. */
function popChip(chip: HTMLElement) {
  if (
    (chip.ownerDocument.defaultView ?? window).matchMedia("(prefers-reduced-motion: reduce)")
      .matches
  )
    return;
  chip.animate([{ scale: 1 }, { scale: 0.92 }, { scale: 1.05 }, { scale: 1 }], {
    duration: 340,
    easing: "ease-out",
  });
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
  persistent: "var(--effort-medium)",
};
const SHORT_LEVEL_LABELS: Readonly<Record<string, string>> = {
  minimal: "Min",
  medium: "Med",
  xhigh: "XHigh",
  persistent: "Persistent",
};
const NARROW_LEVEL_LABELS: Readonly<Record<string, string>> = {
  low: "L",
  medium: "M",
  high: "H",
  xhigh: "XH",
};
// Use the same solid colors in the DOM and the moving glass lens, which only paints background-color.
const SPECTRUM_BAR_TONES = ["#ff6b6b", "#f59e0b", "#22c55e", "#3b82f6", "#ec4899"] as const;
const MAX_EQUAL_WIDTH_LEVELS = 6;

function LevelBars(props: {
  count: number;
  filled: number;
  selected: boolean;
  tone: string | undefined;
  spectrum: boolean;
}) {
  const count = props.spectrum ? SPECTRUM_BAR_TONES.length : Math.max(5, props.count);
  return (
    <span
      aria-hidden="true"
      data-glass-front=""
      className="flex h-2.5 w-3.5 shrink-0 items-end gap-px @max-[24rem]/effort:w-3 @max-[20rem]/effort:w-2.5"
    >
      {Array.from({ length: count }, (_, bar) => {
        const filled = props.spectrum || bar < props.filled;
        return (
          <span
            key={bar}
            className={cn("flex-1 rounded-full bg-current", !filled && "opacity-25")}
            style={{
              height: `${40 + (bar * 60) / (count - 1)}%`,
              backgroundColor:
                props.selected && filled
                  ? props.spectrum
                    ? SPECTRUM_BAR_TONES[bar]
                    : props.tone
                  : undefined,
            }}
          />
        );
      })}
    </span>
  );
}

function PersistentGlyph({ selected }: { selected: boolean }) {
  const gradient = useId();
  return (
    <svg
      // The glass lens caches each SVG by element and text color, even when its stroke changes.
      key={selected ? "gradient" : "neutral"}
      aria-hidden="true"
      data-composer-control-icon
      className="h-2.5 w-4.5 shrink-0 @max-[24rem]/effort:w-3.5"
      viewBox="0 0 24 14"
      fill="none"
    >
      <defs>
        <linearGradient id={gradient}>
          <stop stopColor="var(--effort-medium, #22d3ee)" />
          <stop offset="1" stopColor="var(--effort-xhigh, #c084fc)" />
        </linearGradient>
      </defs>
      <path
        d="M12 7C9 3.7 7.8 2 6 2a5 5 0 0 0 0 10C10 12 14 2 18 2a5 5 0 0 1 0 10C16.2 12 15 10.3 12 7Z"
        stroke={selected ? `url(#${gradient})` : "currentColor"}
        strokeWidth="2"
      />
    </svg>
  );
}

// Up and Down move focus without committing a level, across the track and the option chips.
function moveBetweenRows(event: KeyboardEvent<HTMLElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
  const arrow = event.key === "ArrowDown" || event.key === "ArrowUp";
  if (!arrow && (event.key.length !== 1 || !event.key.trim())) return;
  // A portaled menu handles its own arrow keys.
  if (!event.currentTarget.contains(event.target as Node)) return;
  const frame = event.currentTarget.closest("[data-model-picker-frame]");
  if (!frame) return;
  const rows = Array.from(
    frame.querySelectorAll<HTMLElement>(
      "[data-effort-level]:not(:disabled), [data-effort-row]:not(:disabled)",
    ),
  );
  const index = rows.findIndex((row) => row === frame.ownerDocument.activeElement);
  if (index < 0) return;
  // The slider selects by initial itself. From an option chip, just focus the matching level.
  if (!arrow && rows[index]?.hasAttribute("data-effort-level")) return;
  const next = arrow
    ? rows[index + (event.key === "ArrowDown" ? 1 : -1)]
    : rows.find((row) =>
        row.dataset.effortLevel?.toLowerCase().startsWith(event.key.toLowerCase()),
      );
  if (!next) return;
  event.preventDefault();
  event.stopPropagation();
  next.focus();
  next.scrollIntoView({ block: "nearest" });
}

/**
 * The model's reasoning levels as a radio group whose selection is a liquid glass lens. Left and
 * Right step, Home and End jump to the ends, and a typed letter finds a level by its name.
 */
function EffortSlider(props: {
  label: string;
  choices: ReadonlyArray<{ id: string; label: string }>;
  value: string | null | undefined;
  /** Names the value when it is not one of the choices, such as an "Ultrathink:" prefix. */
  fallbackLabel?: string | null | undefined;
  onPick: (id: string) => void;
  locked: boolean;
}) {
  const messages = useMessages();
  const { label, choices, value, locked } = props;
  // An "Ultrathink:" prefix selects a level the track does not offer.
  const index = choices.findIndex((choice) => choice.id === value);
  const valueId = useId();
  // With no level checked, the group itself says what the value is.
  const unlistedValue = index < 0 ? props.fallbackLabel : null;
  const count = choices.length;
  const last = count - 1;
  const scale = effortBarScale(choices);
  const compact = count > MAX_EQUAL_WIDTH_LEVELS;
  const trackRef = useRef<HTMLDivElement>(null);
  const pick = (next: number) => {
    const choice = choices[Math.min(last, Math.max(0, next))];
    if (choice && choice.id !== value) props.onPick(choice.id);
  };
  // The lens drags the level itself, but not without WebGL2 or under reduced motion: then the
  // level under the pointer is picked as it moves.
  const dragPointer = useRef<number | null>(null);
  const pickAt = (track: HTMLElement, clientX: number) => {
    const buttons = track.querySelectorAll<HTMLElement>('[role="radio"]');
    for (const [index, button] of buttons.entries()) {
      if (clientX < button.getBoundingClientRect().right) return pick(index);
    }
    pick(last);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (locked || event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing)
      return;
    const focusedId =
      event.currentTarget.ownerDocument.activeElement?.getAttribute("data-level-id");
    const focused = choices.findIndex((choice) => choice.id === focusedId);
    let next: number | null = null;
    if (event.key === "ArrowLeft") next = Math.max(0, focused - 1);
    else if (event.key === "ArrowRight") next = Math.min(last, focused + 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else if (event.key.length === 1 && event.key.trim() !== "") {
      const key = event.key.toLowerCase();
      const found = [...choices.slice(focused + 1), ...choices.slice(0, focused + 1)].find(
        (choice) => choice.label.toLowerCase().startsWith(key),
      );
      next = found ? choices.indexOf(found) : null;
    }
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    pick(next);
    // Focus follows the selection, as in any radio group.
    trackRef.current?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  };
  // A model with other levels re-lays the cells: the lens slides to where its level now stands.
  const levelsKey = choices.map((choice) => choice.id).join(" ");
  return (
    // No title row: the cells name the levels and the trigger names the chosen one.
    <div className="py-1">
      {locked ? (
        <div className="pb-1 text-muted-foreground/80 text-xs">
          {messages(ULTRATHINK_IN_BODY_NOTE)}
        </div>
      ) : null}
      {last > 0 ? (
        // The kit's tabs: a liquid glass lens slides between the levels, and can be dragged.
        <div
          ref={trackRef}
          role="radiogroup"
          aria-label={label}
          aria-disabled={locked || undefined}
          aria-describedby={unlistedValue ? valueId : undefined}
          // Locked, no level takes focus: the group does, after a model pick and on the shortcut.
          tabIndex={locked ? -1 : undefined}
          data-effort-row={locked || undefined}
          data-effort-dense={compact || undefined}
          data-glass-host=""
          className={cn(
            "relative isolate grid h-8.5 touch-none rounded-full bg-foreground/[0.06] p-0.5 outline-none select-none",
            compact && "@container/effort",
            locked && "cursor-not-allowed opacity-64",
          )}
          style={{
            gridTemplateColumns: `repeat(${count}, ${compact ? "auto" : "minmax(0, 1fr)"})`,
          }}
          onKeyDownCapture={moveBetweenRows}
          onKeyDown={onKeyDown}
          onPointerDown={(event) => {
            if (locked || event.button !== 0) return;
            if (
              getGlassEngine(event.currentTarget) &&
              !(event.currentTarget.ownerDocument.defaultView ?? window).matchMedia(
                "(prefers-reduced-motion: reduce)",
              ).matches
            )
              return;
            if (dragPointer.current !== null) return;
            dragPointer.current = event.pointerId;
            event.currentTarget.setPointerCapture(event.pointerId);
            pickAt(event.currentTarget, event.clientX);
          }}
          onPointerMove={(event) => {
            if (event.pointerId === dragPointer.current) pickAt(event.currentTarget, event.clientX);
          }}
          onLostPointerCapture={(event) => {
            if (event.pointerId === dragPointer.current) dragPointer.current = null;
          }}
        >
          <GlassLens
            value={index >= 0 ? choices[index]!.id : null}
            layout={levelsKey}
            disabled={locked}
          />
          {unlistedValue ? (
            <span id={valueId} className="sr-only">
              {unlistedValue}
            </span>
          ) : null}
          {choices.map((choice, stop) => {
            const selected = stop === index;
            const ultra = choice.id === "ultra";
            const persistent = choice.id === "persistent";
            const narrowLabel = compact && NARROW_LEVEL_LABELS[choice.id];
            return (
              <button
                key={choice.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={choice.label}
                // One tab stop: the selected level, or the first when none is.
                tabIndex={selected || (index < 0 && stop === 0) ? 0 : -1}
                disabled={locked}
                // Focus lands here after a model pick and on the effort shortcut.
                data-effort-level={choice.label}
                data-level-id={choice.id}
                className={cn(
                  "relative flex min-w-0 cursor-pointer items-center justify-center gap-0.75 rounded-full px-0.5 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-not-allowed [[data-glass-moving]_&]:transition-none",
                  compact &&
                    "font-medium @max-[24rem]/effort:text-2xs @max-[24rem]/effort:font-normal @max-[24rem]/effort:tracking-tight @max-[20rem]/effort:px-px @max-[20rem]/effort:text-3xs",
                  selected && !compact && "font-semibold",
                  selected
                    ? "text-foreground [[data-glass-traveling]_&]:text-muted-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => pick(stop)}
              >
                {selected ? (
                  <span
                    aria-hidden="true"
                    data-glass-highlight=""
                    className={cn(
                      "absolute inset-0 rounded-full bg-glass-highlight shadow-sm/5 ring-1 ring-black/5 dark:ring-white/10 [[data-glass-moving]_&]:opacity-0",
                      ultra &&
                        "bg-linear-to-r from-(--effort-max)/15 via-(--effort-low)/10 to-(--effort-xhigh)/20",
                      persistent &&
                        "bg-linear-to-r from-(--effort-medium)/15 to-(--effort-xhigh)/20",
                    )}
                  />
                ) : null}
                <span
                  aria-hidden="true"
                  className="relative z-20 flex min-w-0 items-center gap-0.75 @max-[24rem]/effort:gap-0.5"
                >
                  {persistent ? (
                    <PersistentGlyph selected={selected} />
                  ) : (
                    <LevelBars
                      count={scale.count}
                      filled={scale.filled(choice.id)}
                      selected={selected}
                      tone={EFFORT_TONES[choice.id]}
                      spectrum={ultra}
                    />
                  )}
                  <span
                    className={cn(
                      "max-w-full truncate",
                      narrowLabel && "@max-[17.5rem]/effort:hidden",
                    )}
                  >
                    {SHORT_LEVEL_LABELS[choice.id] ?? choice.label}
                  </span>
                  {narrowLabel ? (
                    <span className="hidden @max-[17.5rem]/effort:inline">{narrowLabel}</span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/**
 * One select besides reasoning and speed, such as Cyber Access, a context window or an agent's
 * mode. The chip names the option and its choice, and opens the rest upward like permissions.
 */
function OptionMenuChip(props: { descriptor: SelectDescriptor; traits: TraitsSelection }) {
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
      <MenuTrigger
        render={
          <button
            ref={triggerRef}
            type="button"
            data-effort-row
            aria-label={`${descriptor.label}: ${current}`}
            onKeyDown={(event) => {
              if (event.key !== "ArrowRight") return;
              event.preventDefault();
              event.stopPropagation();
              setOpen(true);
            }}
            className={cn(FOOTER_CHIP, "max-w-full")}
          />
        }
      >
        <span className="truncate">{descriptor.label}</span>
        <span className="truncate text-foreground">{current}</span>
        <ChevronUpIcon aria-hidden="true" className="size-3 shrink-0" />
      </MenuTrigger>
      <MenuPopup
        ref={popupRef}
        side="top"
        align="start"
        className="max-w-72"
        data-model-picker-option-menu
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft") return;
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
        }}
        {...composerFloatingLayerProps}
        onBlur={(event) => {
          // Base UI skips focus-out dismissal when a shortcut moves focus programmatically.
          // Check the positioner, not the popup, so Tab through its focus guards still works.
          const container = event.currentTarget.parentElement ?? event.currentTarget;
          if (
            isElementOfAnyWindow(event.relatedTarget) &&
            !container.contains(event.relatedTarget) &&
            !triggerRef.current?.contains(event.relatedTarget)
          ) {
            setOpen(false);
          }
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
                    <span
                      className="line-clamp-2 text-muted-foreground text-xs"
                      data-slot="picker-row-description"
                    >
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

/** A two-state option besides reasoning toggles in place, lit while on. */
function OptionToggleChip(props: { descriptor: BooleanDescriptor; traits: TraitsSelection }) {
  const { descriptor, traits } = props;
  const on = descriptor.currentValue === true;
  return (
    <button
      type="button"
      aria-pressed={on}
      data-checked={on || undefined}
      data-effort-row
      className={cn(FOOTER_CHIP, OPTION_ON)}
      onClick={(event) => {
        popChip(event.currentTarget);
        traits.changeBoolean(descriptor.id, !on);
      }}
    >
      {descriptor.label}
    </button>
  );
}

/** The model's options besides reasoning, speed and Ultracode, one chip each. */
function OptionChips(props: { traits: TraitsSelectionInput }) {
  const traits = useTraitsSelection(props.traits);
  if (traits.modelIsUnavailable) return null;
  const { others } = columnControls(traits.selectDescriptors, traits.booleanDescriptors);
  return others.map((control) =>
    control.kind === "boolean" ? (
      <OptionToggleChip
        key={control.descriptor.id}
        descriptor={control.descriptor}
        traits={traits}
      />
    ) : (
      <OptionMenuChip key={control.descriptor.id} descriptor={control.descriptor} traits={traits} />
    ),
  );
}

function EffortBand(props: { traits: TraitsSelectionInput }) {
  const gt = useGT();
  const traits = useTraitsSelection(props.traits);
  const { effort } = columnControls(traits.selectDescriptors, traits.booleanDescriptors);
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
  if (!effort) return null;
  if (effort.kind === "boolean") {
    // A two-state reasoning switch, such as Thinking, is a two-stop track like any other level set.
    const descriptor = effort.descriptor;
    return (
      <div className="px-1.75 py-1">
        <EffortSlider
          label={descriptor.label}
          choices={[
            { id: "off", label: gt({ context: "reasoning switch state" })`Off` },
            { id: "on", label: gt({ context: "reasoning switch state" })`On` },
          ]}
          value={descriptor.currentValue === true ? "on" : "off"}
          onPick={(id) => traits.changeBoolean(descriptor.id, id === "on")}
          locked={false}
        />
      </div>
    );
  }
  const descriptor = effort.descriptor;
  return (
    <div className="px-1.75 py-1">
      <EffortSlider
        label={descriptor.label}
        choices={selectableProviderOptionChoices(descriptor)}
        value={traits.selectValue(descriptor)}
        fallbackLabel={traits.currentLabel(descriptor)}
        onPick={(id) => traits.changeSelect(descriptor, id)}
        // Ultrathink in the prompt locks the levels.
        locked={descriptor.id === traits.primarySelectDescriptor?.id && traits.ultrathinkInBodyText}
      />
    </div>
  );
}

/**
 * The model picker's reasoning track, docked under the list; the model's other options sit in
 * the footer. Renders nothing for a model without one.
 */
export function ComposerEffortColumn(props: { traits: TraitsSelectionInput | null }) {
  return props.traits ? <EffortBand traits={props.traits} /> : null;
}

/** A modifier that lights up in its own color when on; pressing it again turns it off. */
// Controls inside the glass card are filled, not glass: the effort track's fill, which a toggle
// trades for its colour while on and a menu deepens while open.
const FOOTER_CHIP =
  "flex h-7 cursor-pointer items-center gap-1.5 rounded-full bg-foreground/[0.06] px-2.5 text-muted-foreground text-xs outline-none transition-colors hover:bg-foreground/[0.1] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-popup-open:bg-foreground/[0.1] data-popup-open:text-foreground";
// The effort tones already carry light and dark variants: gold for speed, purple for Ultracode.
const SPEED_ON =
  "data-checked:bg-(--effort-max)/15 data-checked:text-(--effort-max) data-checked:hover:bg-(--effort-max)/20";
const OPTION_ON = "data-checked:bg-foreground/[0.14] data-checked:text-foreground";
const ULTRACODE_ON =
  "data-checked:bg-(--effort-xhigh)/15 data-checked:text-(--effort-xhigh) data-checked:hover:bg-(--effort-xhigh)/20";

function SpeedChip(props: {
  checked: boolean;
  label: string;
  speed: "fast" | "ultrafast" | null;
  description?: string | undefined;
  onToggle: () => void;
}) {
  const { speed } = props;
  const buttonProps = {
    type: "button",
    "aria-pressed": props.checked,
    "data-checked": props.checked || undefined,
    className: cn(FOOTER_CHIP, SPEED_ON),
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      popChip(event.currentTarget);
      props.onToggle();
    },
  } as const;
  const content = (
    <>
      {speed ? <FastBolt ultra={speed === "ultrafast"} /> : null}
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

/**
 * Speed as modifiers over the standard tier: one chip per faster tier, and pressing the lit
 * chip returns to standard.
 */
function SpeedControl(props: { traits: TraitsSelectionInput }) {
  const gt = useGT();
  const traits = useTraitsSelection(props.traits);
  const { speedSelect, fastToggle } = splitSpeed(
    traits.selectDescriptors,
    traits.booleanDescriptors,
  );
  if (traits.modelIsUnavailable) return null;
  if (speedSelect) {
    const [base, ...tiers] = selectableProviderOptionChoices(speedSelect);
    if (!base) return null;
    const value = traits.selectValue(speedSelect);
    return tiers.map((tier) => (
      <SpeedChip
        key={tier.id}
        checked={tier.id === value}
        speed={serviceTierSpeed(tier)}
        label={tier.label}
        description={tier.description}
        onToggle={() => traits.changeSelect(speedSelect, tier.id === value ? base.id : tier.id)}
      />
    ));
  }
  if (!fastToggle) return null;
  const on = fastToggle.currentValue === true;
  return (
    <SpeedChip
      checked={on}
      speed="fast"
      label={gt({ context: "response speed" })`Fast`}
      onToggle={() => traits.changeBoolean(fastToggle.id, !on)}
    />
  );
}

function UltracodeControl(props: { traits: TraitsSelectionInput }) {
  const traits = useTraitsSelection(props.traits);
  const { ultracodeToggle } = splitSpeed(traits.selectDescriptors, traits.booleanDescriptors);
  if (traits.modelIsUnavailable || !ultracodeToggle) return null;
  const on = ultracodeToggle.currentValue === true;
  return (
    <button
      type="button"
      aria-pressed={on}
      data-checked={on || undefined}
      className={cn(FOOTER_CHIP, ULTRACODE_ON)}
      onClick={(event) => {
        popChip(event.currentTarget);
        traits.changeBoolean(ultracodeToggle.id, !on);
      }}
    >
      <WorkflowIcon aria-hidden="true" className="size-3" />
      {ultracodeToggle.label}
    </button>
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
            className={cn("ms-auto", FOOTER_CHIP)}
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
            isElementOfAnyWindow(event.relatedTarget) &&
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
    // 7px inside the popover's 4px padding: its 28px capsules sit 11px in, concentric with the card's corners.
    <div
      onKeyDownCapture={moveBetweenRows}
      className="flex flex-wrap items-center gap-1 px-1.75 pt-0.5 pb-1.75"
    >
      {props.traits ? <SpeedControl traits={props.traits} /> : null}
      {props.traits ? <UltracodeControl traits={props.traits} /> : null}
      {props.traits ? <OptionChips traits={props.traits} /> : null}
      <PermissionsMenu
        runtimeMode={props.runtimeMode}
        options={props.runtimeModeOptions}
        onChange={props.onRuntimeModeChange}
      />
    </div>
  );
}
