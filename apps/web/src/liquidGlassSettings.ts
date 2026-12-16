import * as Schema from "effect/Schema";

import {
  GLASS_CARD_TINT,
  GLASS_TINT,
  MENU,
  QUICK,
  setGlassTempo,
} from "./components/liquid-glass/engine";
import {
  readLocalStorageValue,
  subscribeLocalStorageKey,
  useLocalStorage,
} from "./hooks/useLocalStorage";

const GLASS_SPEED_STORAGE_KEY = "t3code:glass-speed";
const GlassSpeedSchema = Schema.Number;
/** × the kit's own (`default` tempo) timing. Its `quick` tempo is about 2.1–3.4×. */
export const MIN_GLASS_SPEED = 0.5;
export const MAX_GLASS_SPEED = 3;
export const DEFAULT_GLASS_SPEED = 1.5;

// The kit's `default` tempo times for a label that changes (TEMPO_CSS in engine.ts).
const SWAP_SECONDS = 0.38;
const LETTER_SECONDS = 0.4;
const STANDARD_MENU = { open: MENU.open, close: MENU.close };

const clampSpeed = (speed: number) =>
  Number.isFinite(speed)
    ? Math.min(MAX_GLASS_SPEED, Math.max(MIN_GLASS_SPEED, speed))
    : DEFAULT_GLASS_SPEED;

export function useGlassSpeedSetting() {
  const [speed, setSpeed] = useLocalStorage(
    GLASS_SPEED_STORAGE_KEY,
    DEFAULT_GLASS_SPEED,
    GlassSpeedSchema,
  );
  return [clampSpeed(speed), setSpeed] as const;
}

// The kit has two tempos, and reads its `quick` one from QUICK on every opening, so the page
// stays on `quick` and QUICK holds the chosen speed. Labels read their times from CSS variables.
function applyGlassSpeed(speed: number) {
  QUICK.stretch.open = QUICK.stretch.close = speed;
  QUICK.morph.open = QUICK.morph.close = speed;
  QUICK.menu.open = STANDARD_MENU.open / speed;
  QUICK.menu.close = STANDARD_MENU.close / speed;
  const style = document.documentElement.style;
  style.setProperty("--glass-swap-time", `${SWAP_SECONDS / speed}s`);
  style.setProperty("--glass-letter-time", `${LETTER_SECONDS / speed}s`);
  setGlassTempo("quick");
}

const COMPOSER_GLASS_STORAGE_KEY = "t3code:composer-glass";

/** Whether the composer's card is liquid glass, or the frosted CSS pane it falls back to. */
export function useComposerGlassSetting() {
  return useLocalStorage(COMPOSER_GLASS_STORAGE_KEY, true, Schema.Boolean);
}

/**
 * How much tint covers clear glass (0–1), set apart for controls (buttons, fields) and for card
 * and popup surfaces, whose text is read over the page. The kit's own run from 0.6 to 0.85.
 */
const GLASS_TINTS = {
  control: {
    key: "t3code:glass-tint",
    fallback: 0.2,
    target: GLASS_TINT,
    variable: "--app-glass-tint",
  },
  card: {
    key: "t3code:glass-card-tint",
    fallback: 0.6,
    target: GLASS_CARD_TINT,
    variable: "--app-glass-card-tint",
  },
};
type GlassTintKind = keyof typeof GLASS_TINTS;

const clampTint = (kind: GlassTintKind, tint: number) =>
  Number.isFinite(tint) ? Math.min(1, Math.max(0, tint)) : GLASS_TINTS[kind].fallback;

export function useGlassTintSetting(kind: GlassTintKind) {
  const { key, fallback } = GLASS_TINTS[kind];
  const [tint, setTint] = useLocalStorage(key, fallback, Schema.Number);
  return [clampTint(kind, tint), setTint, fallback] as const;
}

// The tints are read as glass draws; the variable is there because a change to html's style is
// what makes the engine draw every glass again.
function applyGlassTint(kind: GlassTintKind) {
  const { key, fallback, target, variable } = GLASS_TINTS[kind];
  const tint = clampTint(kind, readLocalStorageValue(key, fallback, Schema.Number));
  target.value = tint;
  document.documentElement.style.setProperty(variable, String(tint));
}

/** Plays every liquid glass motion at the stored speed and tint, from now on and as they change. */
export function startGlassTempo() {
  const apply = () =>
    applyGlassSpeed(
      clampSpeed(
        readLocalStorageValue(GLASS_SPEED_STORAGE_KEY, DEFAULT_GLASS_SPEED, GlassSpeedSchema),
      ),
    );
  apply();
  const kinds = Object.keys(GLASS_TINTS) as GlassTintKind[];
  for (const kind of kinds) applyGlassTint(kind);
  const stops = [
    subscribeLocalStorageKey(GLASS_SPEED_STORAGE_KEY, apply),
    ...kinds.map((kind) =>
      subscribeLocalStorageKey(GLASS_TINTS[kind].key, () => applyGlassTint(kind)),
    ),
  ];
  return () => {
    for (const stop of stops) stop();
  };
}
