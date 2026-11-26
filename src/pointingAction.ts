/** A point in viewport CSS pixels, independent of the renderer, keyboard or agent UI. */
export interface PointTarget { x: number; y: number }
export type PointTargetSource = PointTarget | (() => PointTarget | null);
export interface PointingSample { point: PointTarget; weight: number }

export type PointingPriority = 'normal' | 'notification';
export interface PointingTarget {
  triggerPointAt(target: PointTargetSource, durationMs?: number, priority?: PointingPriority): boolean;
  cancelPointing(): void;
}

export const POINT_DURATION_MS = 1100;

/** Shared raise / hold / lower timing. Renderers own coordinates and limb geometry. */
export class PointingAction {
  private source: PointTargetSource | null = null;
  private startedAt = 0;
  private priority: PointingPriority = 'normal';
  private durationMs = POINT_DURATION_MS;

  public start(source: PointTargetSource, durationMs = POINT_DURATION_MS, now = performance.now(), priority: PointingPriority = 'normal'): void {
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
    const point = typeof this.source === 'function' ? this.source() : this.source;
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      this.cancel();
      return null;
    }
    const t = Math.max(0, age / this.durationMs);
    const ramp = Math.min(1, t / 0.25, (1 - t) / 0.30);
    return { point, weight: ramp * ramp * (3 - 2 * ramp) };
  }
}
