import * as Schema from "effect/Schema";

import { MENU, QUICK, setGlassTempo } from "./components/liquid-glass/engine";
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

/** Plays every liquid glass motion at the stored speed, from now on and as it changes. */
export function startGlassTempo() {
  const apply = () =>
    applyGlassSpeed(
      clampSpeed(
        readLocalStorageValue(GLASS_SPEED_STORAGE_KEY, DEFAULT_GLASS_SPEED, GlassSpeedSchema),
      ),
    );
  apply();
  return subscribeLocalStorageKey(GLASS_SPEED_STORAGE_KEY, apply);
}
