/** A spring's stiffness and damping, for mass 1. */
export interface Edge {
  readonly stiffness: number;
  readonly damping: number;
}
/** Both edges of a moving mark along one axis, with their velocities per second. */
export interface Edges {
  start: number;
  end: number;
  startVelocity: number;
  endVelocity: number;
}

// The front edge runs a fast spring and the back edge a slow one, so a mark stretches toward its
// new place and then gathers in behind it.
export const LEAD: Edge = { stiffness: 784, damping: 48.2 };
export const TRAIL: Edge = { stiffness: 289, damping: 29.2 };
const STEPS_PER_SECOND = 240;
const STEPS_PER_FRAME = 4;
export const FRAME_MS = (1000 * STEPS_PER_FRAME) / STEPS_PER_SECOND;

/**
 * Runs both springs to rest once and keeps one sample per 60 Hz frame. The samples become
 * keyframes, so the glide plays on the compositor and a busy main thread cannot stall it.
 * `precision` is how close counts as arrived, in the caller's unit (px by default).
 */
export function trajectory(from: Edges, start: number, end: number, precision = 0.05) {
  const down = start >= from.start;
  const startEdge = down ? TRAIL : LEAD;
  const endEdge = down ? LEAD : TRAIL;
  const h = 1 / STEPS_PER_SECOND;
  const state = { ...from };
  const frames: Edges[] = [{ ...state }];
  for (let step = 1; step <= STEPS_PER_SECOND * 2; step += 1) {
    state.startVelocity +=
      (-startEdge.stiffness * (state.start - start) - startEdge.damping * state.startVelocity) * h;
    state.start += state.startVelocity * h;
    state.endVelocity +=
      (-endEdge.stiffness * (state.end - end) - endEdge.damping * state.endVelocity) * h;
    state.end += state.endVelocity * h;
    const settled =
      Math.abs(state.start - start) < precision &&
      Math.abs(state.end - end) < precision &&
      Math.abs(state.startVelocity) < precision * 20 &&
      Math.abs(state.endVelocity) < precision * 20;
    if (settled) break;
    if (step % STEPS_PER_FRAME === 0) frames.push({ ...state });
  }
  frames.push({ start, end, startVelocity: 0, endVelocity: 0 });
  return frames;
}

/** Where a running glide stands `elapsed` ms in, so a new target keeps its momentum. */
export function edgesAt(frames: readonly Edges[], elapsed: number): Edges {
  const position = Math.max(0, elapsed / FRAME_MS);
  const index = Math.floor(position);
  const a = frames[Math.min(index, frames.length - 1)]!;
  const b = frames[Math.min(index + 1, frames.length - 1)]!;
  const t = position - index;
  const mix = (x: number, y: number) => x + (y - x) * t;
  return {
    start: mix(a.start, b.start),
    end: mix(a.end, b.end),
    startVelocity: mix(a.startVelocity, b.startVelocity),
    endVelocity: mix(a.endVelocity, b.endVelocity),
  };
}
