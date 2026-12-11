import { useEffect, type PointerEvent } from "react";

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

// Design units of the kit's checkbox: a 100-unit glass cap over a recessed box that holds the mark.
const BOX = 100;
const MARGIN = { x: 40, top: 40, bottom: 120 };
// The cap overhangs the box and bends it at rest too, so the glass always reads as glass.
const CAP = 1.2;
const REST_BEND = 0.55;
const SWELL = 1.18;
const BOX_RADIUS = 30;

export interface CapState {
  readonly shape: "box" | "circle";
  readonly mark: "check" | "dash" | "dot";
  readonly on: boolean;
  readonly invalid: boolean;
  /** The checkbox's contrast variant draws a stronger rim. */
  readonly contrast: boolean;
}

export class GlassCapScene extends GlassControlScene {
  private state: CapState = {
    shape: "box",
    mark: "check",
    on: false,
    invalid: false,
    contrast: false,
  };
  private fill: Spring = { x: 0, v: 0 };
  private press: Spring = { x: 0, v: 0 };
  private pressed = false;
  private placed = false;
  private box = 16;

  set(state: CapState) {
    this.state = state;
    // A box that mounts checked does not fill in.
    if (!this.placed) {
      this.placed = true;
      this.fill = { x: state.on ? 1 : 0, v: 0 };
    }
    this.wake();
  }

  readonly handlers = {
    onPointerDown: (_event: PointerEvent<HTMLElement>) => this.hold(true),
    onPointerUp: (_event: PointerEvent<HTMLElement>) => this.hold(false),
    onPointerLeave: (_event: PointerEvent<HTMLElement>) => this.hold(false),
    onPointerCancel: (_event: PointerEvent<HTMLElement>) => this.hold(false),
  };

  private hold(pressed: boolean) {
    if (this.pressed === pressed) return;
    this.pressed = pressed;
    this.wake();
  }

  protected frame(hostWidth: number, hostHeight: number): GlassFrame | null {
    const box = Math.min(hostWidth, hostHeight);
    if (box === 0) return null;
    this.box = box;
    const unit = box / BOX;
    return {
      left: -MARGIN.x * unit,
      top: -MARGIN.top * unit,
      width: (BOX + MARGIN.x * 2) * unit,
      height: (BOX + MARGIN.top + MARGIN.bottom) * unit,
      unit,
    };
  }

  step(dt: number, reducedMotion: boolean) {
    const { on } = this.state;
    if (reducedMotion) {
      this.fill = { x: on ? 1 : 0, v: 0 };
      this.press = { x: this.pressed ? 1 : 0, v: 0 };
      return false;
    }
    const filling = stepSpring(this.fill, on ? 1 : 0, 18, 1, dt);
    const pressing = stepSpring(this.press, this.pressed ? 1 : 0, PRESS.omega, PRESS.zeta, dt);
    return filling || pressing;
  }

  protected paint(bg: CanvasRenderingContext2D, tokens: GlassTokens, palette: GlassPalette) {
    const { shape, mark, invalid, contrast } = this.state;
    const unit = this.unit;
    const box = this.box;
    const radius = shape === "circle" ? BOX / 2 : BOX_RADIUS;
    const x = MARGIN.x * unit;
    const y = MARGIN.top * unit;
    const r = (radius / BOX) * box;
    roundRect(bg, x, y, box, box, r);
    bg.fillStyle = tokens.well;
    bg.fill();
    const rim = Math.max(1, box * 0.07);
    bg.save();
    bg.globalAlpha = invalid ? 0.7 : contrast ? 0.55 : 1;
    bg.lineWidth = rim;
    bg.strokeStyle = invalid ? palette.destructive : contrast ? palette.foreground : palette.input;
    roundRect(bg, x + rim / 2, y + rim / 2, box - rim, box - rim, Math.max(0, r - rim / 2));
    bg.stroke();
    bg.restore();
    const progress = saturate(this.fill.x);
    if (progress > 0) {
      bg.save();
      bg.globalAlpha = progress;
      roundRect(bg, x, y, box, box, r);
      bg.fillStyle = palette.primary;
      bg.fill();
      drawMark(bg, mark, progress, x + box / 2, y + box / 2, box, palette.primaryForeground);
      bg.restore();
    }
    const scaled = scaleOptics(sliderOptics, (BOX * CAP * SWELL) / 120);
    const optics = {
      ...scaled,
      restRefraction: scaled.refraction * REST_BEND,
      cornerRadius: radius * CAP * SWELL,
    };
    const lens = pressedLens(
      this.press.x,
      { w: BOX * CAP, h: BOX * CAP },
      { w: BOX * CAP * SWELL, h: BOX * CAP * SWELL },
      0,
      optics,
    );
    return {
      ...lens,
      radius: radius * (lens.hy / (BOX / 2)),
      x: MARGIN.x + BOX / 2,
      y: MARGIN.top + BOX / 2,
      stretchX: 1,
      stretchY: 1,
      shiftX: 0,
    };
  }
}

/** The mark draws itself in as the fill arrives. */
function drawMark(
  ctx: CanvasRenderingContext2D,
  mark: CapState["mark"],
  progress: number,
  cx: number,
  cy: number,
  box: number,
  color: string,
) {
  if (progress <= 0.02) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = box * 0.13;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (mark === "dot") {
    ctx.beginPath();
    ctx.arc(cx, cy, box * 0.2 * progress, 0, Math.PI * 2);
    ctx.fill();
  } else if (mark === "dash") {
    const half = box * 0.22 * progress;
    ctx.beginPath();
    ctx.moveTo(cx - half, cy);
    ctx.lineTo(cx + half, cy);
    ctx.stroke();
  } else {
    const points = [
      [-0.27, 0.02],
      [-0.08, 0.2],
      [0.29, -0.2],
    ].map(([px = 0, py = 0]) => [cx + px * box, cy + py * box] as const);
    const [a, b, c] = points;
    if (!a || !b || !c) return;
    const first = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const second = Math.hypot(c[0] - b[0], c[1] - b[1]);
    ctx.setLineDash([first + second, first + second]);
    ctx.lineDashOffset = (first + second) * (1 - progress);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineTo(c[0], c[1]);
    ctx.stroke();
  }
  ctx.restore();
}

export function GlassCapCanvas({
  scene,
  shape,
  mark,
  on,
  invalid,
  contrast,
}: CapState & { readonly scene: GlassCapScene }) {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hands the renderer's scene the control's state; Base UI owns it.
  useEffect(() => {
    scene.set({ shape, mark, on, invalid, contrast });
  }, [scene, shape, mark, on, invalid, contrast]);
  return <GlassControlCanvas scene={scene} />;
}
