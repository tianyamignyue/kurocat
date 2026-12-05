/** A point in viewport CSS pixels, independent of the renderer, keyboard or agent UI. */
export interface PointTarget { x: number; y: number }
export type PointTargetSource = PointTarget | ((phase: number) => PointTarget | null);
export type PawGesture = 'point' | 'sweep';
export interface PointingSample { point: PointTarget; weight: number; gesture: PawGesture }

export type PointingPriority = 'normal' | 'notification';
export interface PointingTarget {
  triggerPointAt(target: PointTargetSource, durationMs?: number, priority?: PointingPriority, gesture?: PawGesture): boolean;
  cancelPointing(): void;
}

export const POINT_DURATION_MS = 1100;

/** Shared raise / hold / lower timing. Renderers own coordinates and limb geometry. */
export class PointingAction {
  private source: PointTargetSource | null = null;
  private gesture: PawGesture = 'point';
  private startedAt = 0;
  private priority: PointingPriority = 'normal';
  private durationMs = POINT_DURATION_MS;

  public start(source: PointTargetSource, durationMs = POINT_DURATION_MS, now = performance.now(), priority: PointingPriority = 'normal', gesture: PawGesture = 'point'): void {
    this.gesture = gesture;
    this.source = typeof source === 'function' ? source : { ...source };
    this.startedAt = now;
    this.priority = priority;
    this.durationMs = Number.isFinite(durationMs) ? Math.max(600, Math.min(3000, durationMs)) : POINT_DURATION_MS;
  }

  public cancel(): void { this.source = null; }

  public cancelForInput(): void {
    if (this.priority !== 'notification') this.cancel();
  }

  public sample(now = performance.now()): PointingSample | null {
    if (!this.source) return null;
    const age = now - this.startedAt;
    if (age >= this.durationMs) { this.cancel(); return null; }
    const t = Math.max(0, age / this.durationMs);
    const point = typeof this.source === 'function' ? this.source(t) : this.source;
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      this.cancel();
      return null;
    }
    const ramp = this.gesture === 'point' ? Math.min(1, t / 0.25, (1 - t) / 0.30)
      : Math.min(1, t / 0.20, (1 - t) / 0.23);
    return { point, gesture: this.gesture, weight: ramp * ramp * (3 - 2 * ramp) };
  }
}

/** Sweep the left paw between viewport points. Moving targets are resolved each frame. */
export function triggerSweep(
  target: PointingTarget,
  endpoints: { from: PointTarget; to: PointTarget } | (() => { from: PointTarget; to: PointTarget } | null),
  options: { durationMs?: number; priority?: PointingPriority; onProgress?: (progress: number) => void } = {},
): boolean {
  return target.triggerPointAt(phase => {
    const path = typeof endpoints === 'function' ? endpoints() : endpoints;
    if (!path) return null;
    const progress = Math.max(0, Math.min(1, (phase - 0.25) / 0.45));
    options.onProgress?.(progress);
    return {
      x: path.from.x + (path.to.x - path.from.x) * progress,
      y: path.from.y + (path.to.y - path.from.y) * progress,
    };
  }, options.durationMs, options.priority, 'sweep');
}
