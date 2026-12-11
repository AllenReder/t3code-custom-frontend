import { useEffect, type PointerEvent } from "react";

import { drawTrack, scaleOptics } from "../liquid-glass/controls/glass/draw";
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

// Design units of the kit's switch: a 60-unit track and a 51-unit knob, iOS proportions.
const TRACK_HEIGHT = 60;
const KNOB_HEIGHT = 51;
const KNOB_PILL_WIDTH = 81;
const PAD = (TRACK_HEIGHT - KNOB_HEIGHT) / 2;
// The 100-unit track is a 30x18 switch, whose knob is a circle; the kit's 137-unit track has a pill.
const CIRCLE_TRACK = 100;
const PILL_TRACK = 137;
const MARGIN = { x: 50, top: 30, bottom: 80 };
const LENS_SCALE = 1.55;
const REFRACTION = 26;
const KNOB_BOUNCE = 0.3;
/** A flick: let go while the knob still moves at least `speed` px per ms over the last `window` ms. */
const FLICK = { speed: 0.11, window: 80 };

const knobWidth = (trackWidth: number) =>
  Math.min(
    KNOB_PILL_WIDTH,
    Math.max(
      KNOB_HEIGHT,
      KNOB_HEIGHT +
        ((trackWidth - CIRCLE_TRACK) * (KNOB_PILL_WIDTH - KNOB_HEIGHT)) /
          (PILL_TRACK - CIRCLE_TRACK),
    ),
  );

interface SwitchState {
  readonly checked: boolean;
  readonly mixed: boolean;
  readonly disabled: boolean;
  readonly readOnly: boolean;
}

export class GlassSwitchScene extends GlassControlScene {
  private state: SwitchState = { checked: false, mixed: false, disabled: false, readOnly: false };
  private pos: Spring = { x: 0, v: 0 };
  private press: Spring = { x: 0, v: 0 };
  private pressed = false;
  private dragPos: number | null = null;
  private drag: {
    id: number;
    startX: number;
    startPos: number;
    moved: boolean;
    trail: { x: number; t: number }[];
  } | null = null;
  private placed = false;
  private vetoClick = false;
  private trackWidth = PILL_TRACK;
  private travelPx = 1;

  set(state: SwitchState) {
    this.state = state;
    // A switch that mounts on does not slide in.
    if (!this.placed) {
      this.placed = true;
      this.pos = { x: state.mixed ? 0.5 : state.checked ? 1 : 0, v: 0 };
    }
    this.wake();
  }

  /** The click that ends a drag toggles nothing when the drag ended where it began. */
  takeClickVeto() {
    const veto = this.vetoClick;
    this.vetoClick = false;
    return veto;
  }

  readonly handlers = {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      const { disabled, readOnly, checked } = this.state;
      this.vetoClick = false;
      if (disabled || readOnly || event.button !== 0 || this.drag) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      this.pressed = true;
      const x = this.localX(event);
      this.drag = {
        id: event.pointerId,
        startX: x,
        startPos: checked ? 1 : 0,
        moved: false,
        trail: [{ x, t: event.timeStamp }],
      };
      this.wake();
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const drag = this.drag;
      if (!drag || event.pointerId !== drag.id) return;
      const x = this.localX(event);
      drag.trail.push({ x, t: event.timeStamp });
      while (drag.trail.length > 2 && event.timeStamp - (drag.trail[0]?.t ?? 0) > FLICK.window) {
        drag.trail.shift();
      }
      const dx = x - drag.startX;
      if (!drag.moved && Math.abs(dx) < 3) return;
      drag.moved = true;
      this.dragPos = saturate(drag.startPos + dx / this.travelPx);
      this.wake();
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const drag = this.drag;
      if (drag && event.pointerId !== drag.id) return;
      this.drag = null;
      this.pressed = false;
      const dragPos = this.dragPos;
      this.dragPos = null;
      this.wake();
      // A tap is the click's to toggle; a pointercancel means the browser took the gesture.
      if (!drag || !drag.moved || event.type === "pointercancel") return;
      const first = drag.trail[0];
      const span = first ? event.timeStamp - first.t : 0;
      const speed =
        first && span > 0 && span <= FLICK.window * 2 ? (this.localX(event) - first.x) / span : 0;
      const next = Math.abs(speed) >= FLICK.speed ? speed > 0 : (dragPos ?? 0) > 0.5;
      this.vetoClick = next === this.state.checked;
    },
  };

  private localX(event: PointerEvent<HTMLElement>) {
    return event.clientX - event.currentTarget.getBoundingClientRect().left;
  }

  protected frame(hostWidth: number, hostHeight: number): GlassFrame | null {
    if (hostWidth === 0 || hostHeight === 0) return null;
    const unit = hostHeight / TRACK_HEIGHT;
    this.trackWidth = hostWidth / unit;
    const knob = knobWidth(this.trackWidth);
    this.travelPx = (this.trackWidth - knob - PAD * 2) * unit;
    return {
      left: -MARGIN.x * unit,
      top: -MARGIN.top * unit,
      width: (this.trackWidth + MARGIN.x * 2) * unit,
      height: (TRACK_HEIGHT + MARGIN.top + MARGIN.bottom) * unit,
      unit,
    };
  }

  step(dt: number, reducedMotion: boolean) {
    const { checked, mixed } = this.state;
    const rest = mixed ? 0.5 : checked ? 1 : 0;
    const target = this.dragPos ?? rest;
    if (reducedMotion) {
      this.pos = { x: target, v: 0 };
      this.press = { x: this.pressed ? 1 : 0, v: 0 };
      return false;
    }
    // The knob swells into the clear lens while it crosses the track, then settles.
    const travelling = this.dragPos === null && Math.abs(this.pos.x - target) > 0.08;
    const moving =
      this.dragPos === null
        ? stepSpring(this.pos, target, 15, 1 - KNOB_BOUNCE, dt)
        : stepSpring(this.pos, target, 40, 1, dt);
    const pressing = stepSpring(
      this.press,
      this.pressed || travelling ? 1 : 0,
      PRESS.omega,
      PRESS.zeta,
      dt,
    );
    return moving || pressing;
  }

  protected paint(bg: CanvasRenderingContext2D, _tokens: GlassTokens, palette: GlassPalette) {
    const unit = this.unit;
    const track = this.trackWidth;
    const knob = knobWidth(track);
    const cy = MARGIN.top + TRACK_HEIGHT / 2;
    drawTrack(bg, {
      x: MARGIN.x * unit,
      y: cy * unit,
      length: track * unit,
      height: TRACK_HEIGHT * unit,
      fillEnd: (MARGIN.x + track) * unit,
      track: palette.input,
      accent: palette.primary,
      fillOpacity: saturate(this.pos.x),
    });
    const k = (KNOB_HEIGHT * LENS_SCALE) / 120;
    const optics = { ...scaleOptics(sliderOptics, k), refraction: REFRACTION, cornerRadius: 999 };
    const lens = pressedLens(
      this.press.x,
      { w: knob, h: KNOB_HEIGHT },
      { w: knob * LENS_SCALE, h: KNOB_HEIGHT * LENS_SCALE },
      1,
      optics,
    );
    return {
      ...lens,
      x: MARGIN.x + PAD + knob / 2 + this.pos.x * (track - knob - PAD * 2),
      y: cy,
      stretchX: 1,
      stretchY: 1,
      shiftX: 0,
      // The resting knob stays a white pill in both themes.
      frostCenter: "#ffffff",
      frostEdge: "#e9ebef",
    };
  }
}

export function GlassSwitchCanvas({
  scene,
  ...state
}: SwitchState & { readonly scene: GlassSwitchScene }) {
  const { checked, mixed, disabled, readOnly } = state;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hands the renderer's scene the switch's state; Base UI owns it.
  useEffect(() => {
    scene.set({ checked, mixed, disabled, readOnly });
  }, [scene, checked, mixed, disabled, readOnly]);
  return <GlassControlCanvas scene={scene} />;
}
