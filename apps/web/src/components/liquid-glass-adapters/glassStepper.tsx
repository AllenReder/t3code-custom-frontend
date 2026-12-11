import { useEffect } from "react";

import { roundRect, scaleOptics } from "../liquid-glass/controls/glass/draw";
import {
  PRESS,
  pressedLens,
  saturate,
  sliderOptics,
  stepSpring,
  type Spring,
} from "../liquid-glass/controls/glass/physics";
import type { GlassTokens } from "../liquid-glass/controls/glass/tokens";
import { GlassControlCanvas, GlassControlScene, type GlassFrame } from "./glassControl";
import type { GlassPalette } from "./glassPalette";

// The kit's range slider holds a 245 x 120 lens over a 132 x 68 thumb; the stepper's pill is that thumb.
const REST_HEIGHT = 68;
const LENS = { w: 245, h: 120 };
const REST_WIDTH = 132;
/** How much of the kit's held lens the pill grows into; a stepper sits in a tight popup. */
const LENS_SCALE = 0.8;
const MARGIN = { x: 50, top: 50, bottom: 120 };
/** The pill sits this many px inside the track, as the CSS pill does. */
const INSET = 2;
const TRACK_ALPHA = 0.06;

export interface StepperState {
  readonly count: number;
  /** The chosen level, or -1 while none is. */
  readonly index: number;
  /** Where a drag holds the pill, in levels. */
  readonly drag: number | null;
}

export class GlassStepperScene extends GlassControlScene {
  protected override surfaceColor = "popover" as const;
  private state: StepperState = { count: 1, index: -1, drag: null };
  private pos: Spring = { x: 0, v: 0 };
  private press: Spring = { x: 0, v: 0 };
  private stretch = 0;
  private pressed = false;
  private placed = false;
  private trackWidth = 0;
  private trackHeight = 0;

  set(state: StepperState) {
    const before = this.state;
    this.state = state;
    if (!this.placed || before.index < 0) {
      this.placed = true;
      this.pos = { x: Math.max(0, state.index), v: 0 };
    } else if (before.count !== state.count) {
      // The levels re-lay out in one frame: the pill keeps its place along the track.
      this.pos.x = ((this.pos.x + 0.5) * state.count) / before.count - 0.5;
    }
    this.wake();
  }

  /** Holding the track lifts the pill into a lens. */
  hold(pressed: boolean) {
    this.pressed = pressed;
    this.wake();
  }

  protected frame(hostWidth: number, hostHeight: number): GlassFrame | null {
    if (hostWidth === 0 || hostHeight === 0) return null;
    const unit = (hostHeight - INSET * 2) / REST_HEIGHT;
    this.trackWidth = hostWidth;
    this.trackHeight = hostHeight;
    return {
      left: -MARGIN.x * unit,
      top: -MARGIN.top * unit,
      width: hostWidth + MARGIN.x * 2 * unit,
      height: hostHeight + (MARGIN.top + MARGIN.bottom) * unit,
      unit,
    };
  }

  step(dt: number, reducedMotion: boolean) {
    const { drag, index } = this.state;
    const target = drag ?? Math.max(0, index);
    const pressTarget = this.pressed ? 1 : 0;
    if (reducedMotion) {
      this.pos = { x: target, v: 0 };
      this.press = { x: pressTarget, v: 0 };
      this.stretch = 0;
      return false;
    }
    const moving =
      drag === null
        ? stepSpring(this.pos, target, 15, 0.75, dt)
        : stepSpring(this.pos, target, 40, 1, dt);
    const pressing = stepSpring(this.press, pressTarget, PRESS.omega, PRESS.zeta, dt);
    // Velocity squashes and stretches the pill as it moves.
    const cell = this.cellWidth() / this.unit;
    const stretch = Math.max(-0.04, Math.min(0.04, this.pos.v * cell * 9e-5));
    this.stretch += (stretch - this.stretch) * Math.min(1, dt * 18);
    return moving || pressing || Math.abs(this.stretch) > 1e-4;
  }

  private cellWidth() {
    return (this.trackWidth - INSET * 2) / Math.max(1, this.state.count);
  }

  protected paint(bg: CanvasRenderingContext2D, tokens: GlassTokens, palette: GlassPalette) {
    const unit = this.unit;
    const mx = MARGIN.x * unit;
    const my = MARGIN.top * unit;
    bg.save();
    bg.globalAlpha = TRACK_ALPHA;
    roundRect(bg, mx, my, this.trackWidth, this.trackHeight, this.trackHeight / 2);
    bg.fillStyle = palette.foreground;
    bg.fill();
    bg.restore();

    const { index, drag } = this.state;
    const cell = this.cellWidth() / unit;
    const rest = { w: cell, h: REST_HEIGHT };
    const held = {
      w: cell + (LENS.w - REST_WIDTH) * LENS_SCALE,
      h: LENS.h * LENS_SCALE,
    };
    const optics = { ...scaleOptics(sliderOptics, LENS_SCALE), cornerRadius: 999 };
    const lens = pressedLens(this.press.x, rest, held, 1, optics);
    const pc = saturate(this.press.x);
    // Keeps the grown lens inside the track's length, as the kit's slider does.
    const inset = lens.hx * (1 - 0.44 * pc);
    const center = (INSET + (this.pos.x + 0.5) * this.cellWidth()) / unit;
    const length = this.trackWidth / unit;
    return {
      ...lens,
      x: MARGIN.x + Math.min(length - inset, Math.max(inset, center)),
      y: MARGIN.top + this.trackHeight / unit / 2,
      stretchX: 1 + Math.abs(this.stretch),
      stretchY: 1 - Math.abs(this.stretch) * 0.45,
      shiftX: this.stretch * -60,
      visible: index >= 0 || drag !== null,
    };
  }
}

export function GlassStepperCanvas({
  scene,
  count,
  index,
  drag,
}: StepperState & { readonly scene: GlassStepperScene }) {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hands the renderer's scene the stepper's level and drag; the parent owns them.
  useEffect(() => {
    scene.set({ count, index, drag });
  }, [scene, count, index, drag]);
  return <GlassControlCanvas scene={scene} />;
}
