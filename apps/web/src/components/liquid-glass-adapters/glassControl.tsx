import { useEffect } from "react";

import type { LensState } from "../liquid-glass/controls/glass/physics";
import type { GlassViewSpec } from "../liquid-glass/controls/glass/runtime";
import type { GlassTokens } from "../liquid-glass/controls/glass/tokens";
import { useGlassCanvas } from "../liquid-glass/controls/glass/useGlassCanvas";
import { observeResize } from "~/lib/observeResize";
import { readGlassPalette, type GlassPalette } from "./glassPalette";

/** Set on a control's host once its glass has drawn; the CSS look gives way to it. */
const GLASS_DRAWN_ATTRIBUTE = "data-glass-drawn";

/**
 * The focus ring of a host whose glass has drawn. The host's own ring sits under the canvas, so a
 * pseudo-element paints it above, inset so no ancestor clips it, with a gap so it shows on a track
 * that has the ring's colour.
 */
export const GLASS_FOCUS_RING =
  "data-glass-drawn:focus-visible:after:pointer-events-none data-glass-drawn:focus-visible:after:absolute data-glass-drawn:focus-visible:after:inset-0 data-glass-drawn:focus-visible:after:rounded-[inherit] data-glass-drawn:focus-visible:after:shadow-[inset_0_0_0_1px_var(--background),inset_0_0_0_3px_var(--ring)]";

/** Where the canvas sits around its host, in CSS px. */
export interface GlassFrame {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  /** CSS px per design unit of the kit's lens shader. */
  readonly unit: number;
}

const HIDDEN_LENS: LensState = {
  x: 0,
  y: 0,
  hx: 1,
  hy: 1,
  radius: 0,
  bevel: 1,
  refract: 0,
  mag: 0,
  disp: 0,
  blurCenter: 0,
  blurEdge: 0,
  frost: 0,
  rim: 0,
  caustic: 0,
  inner: 0,
  topRefl: 0,
  shadowOpacity: 0,
  shadowSoftness: 1,
  shadowOffset: 0,
  stretchX: 1,
  stretchY: 1,
  shiftX: 0,
  visible: false,
};

/**
 * What a control hands the kit's shared renderer: its springs, its layers and the lens, drawn on
 * demand. The host's own size, measured, fixes the geometry, so CSS stays in charge of how big the
 * control is. Until a frame has drawn, the host keeps its CSS look.
 */
export abstract class GlassControlScene implements GlassViewSpec {
  width = 2;
  height = 2;
  unit = 1;
  // Each present of a lit control costs a GPU pass and a copy, so the rim keeps fixed lighting.
  cursorLight = false;

  private host: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private wakeRenderer: (() => void) | null = null;
  private drawn = false;
  private sized = false;
  private surface = "";

  /** The theme colour the glass refracts where nothing is drawn beneath it. */
  protected surfaceColor: "background" | "popover" = "background";

  protected abstract frame(hostWidth: number, hostHeight: number): GlassFrame | null;
  abstract step(dt: number, reducedMotion: boolean): boolean;
  protected abstract paint(
    bg: CanvasRenderingContext2D,
    tokens: GlassTokens,
    palette: GlassPalette,
  ): LensState;

  draw(bg: CanvasRenderingContext2D, _fg: CanvasRenderingContext2D, tokens: GlassTokens) {
    const { host, canvas } = this;
    if (!host || !canvas || !this.sized) return HIDDEN_LENS;
    const palette = readGlassPalette(canvas);
    const surface = palette[this.surfaceColor];
    if (surface !== this.surface) {
      this.surface = surface;
      canvas.style.setProperty("--glass-surface", surface);
    }
    const lens = this.paint(bg, tokens, palette);
    if (!this.drawn) {
      this.drawn = true;
      host.setAttribute(GLASS_DRAWN_ATTRIBUTE, "");
    }
    return lens;
  }

  /** Repaints on the renderer's next frame. */
  protected wake() {
    this.wakeRenderer?.();
  }

  private refit = () => {
    const { host, canvas } = this;
    if (!host || !canvas) return;
    const frame = this.frame(host.offsetWidth, host.offsetHeight);
    if (!frame) return;
    this.sized = true;
    this.width = frame.width;
    this.height = frame.height;
    this.unit = frame.unit;
    canvas.style.left = `${frame.left}px`;
    canvas.style.top = `${frame.top}px`;
    canvas.style.width = `${frame.width}px`;
    canvas.style.height = `${frame.height}px`;
    this.wake();
  };

  /** Ties the scene to its canvas and host; the returned function lets go. */
  attach(canvas: HTMLCanvasElement, host: HTMLElement, wake: () => void): () => void {
    this.canvas = canvas;
    this.host = host;
    this.wakeRenderer = wake;
    const unobserve = observeResize(host, this.refit);
    this.refit();
    return () => {
      unobserve();
      host.removeAttribute(GLASS_DRAWN_ATTRIBUTE);
      this.drawn = false;
      this.sized = false;
      this.canvas = null;
      this.host = null;
      this.wakeRenderer = null;
    };
  }
}

/** Drawn only where the renderer can run; `data-glass-disabled` leaves the host's CSS look. */
export function GlassControlCanvas({ scene }: { readonly scene: GlassControlScene }) {
  return document.documentElement.hasAttribute("data-glass-disabled") ? null : (
    <GlassCanvas scene={scene} />
  );
}

function GlassCanvas({ scene }: { readonly scene: GlassControlScene }) {
  const { canvasRef, invalidate } = useGlassCanvas(scene);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Ties the scene to its canvas, host and the shared resize observer.
  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;
    return scene.attach(canvas, host, invalidate);
  }, [scene, canvasRef, invalidate]);
  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute" />;
}
