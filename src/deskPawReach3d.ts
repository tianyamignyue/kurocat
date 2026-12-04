import { Matrix4, Vector3 } from 'three';
import { PAW_IK_PROFILES } from './pawIkProfiles';
import { solveTwoBoneIk } from './pawIkSolver';

export type DeskPawAction = 'keyboard' | 'mouse';

export const deskPawReach = {
  shoulderTravel: 0.22,
  shoulderSpeed: 30,
  torsoForward: 0.58,
  torsoSquash: 0.21,
  torsoStart: 0.14,
  torsoFull: 0.49,
};

/** Per-paw shoulder girdle and rigid arm. Positions are in scene space. */
export class DeskPawReach3D {
  readonly shoulder = new Vector3();
  readonly elbow = new Vector3();
  readonly wrist = new Vector3();
  private readonly slide = new Vector3();
  private readonly direction = new Vector3();
  private shoulderTravel = 0;
  private action: DeskPawAction = 'keyboard';

  constructor(private readonly size = 1) {}

  /** Measure from the neutral shoulder, so leaning forward does not turn its own demand off. */
  torsoDemand(neutral: Vector3, target: Vector3, action: DeskPawAction): number {
    const { upperLength, lowerLength } = PAW_IK_PROFILES[action];
    const excess = neutral.distanceTo(target) / this.size - upperLength - lowerLength;
    const { torsoStart, torsoFull } = deskPawReach;
    const u = Math.min(1, Math.max(0, (excess - torsoStart) / (torsoFull - torsoStart)));
    return u * u * (3 - 2 * u);
  }

  solve(base: Vector3, target: Vector3, side: number, world: Matrix4, dt: number,
    action: DeskPawAction | undefined, contact = target): void {
    if (action) this.action = action;
    const profile = PAW_IK_PROFILES[this.action];
    const upperLength = profile.upperLength * this.size;
    const lowerLength = profile.lowerLength * this.size;
    const armLength = upperLength + lowerLength;
    // The mouse contact can remain beyond the already constrained paw spring.
    const dir = this.direction.subVectors(contact, base);
    const d = dir.length();
    const travel = action ? Math.min(deskPawReach.shoulderTravel * this.size, Math.max(0, d - armLength + 0.025 * this.size)) : 0;
    dir.multiplyScalar(d > 0 ? travel / d : 0);
    this.slide.lerp(dir, 1 - Math.exp(-deskPawReach.shoulderSpeed * dt));
    this.shoulderTravel = this.slide.length();
    this.shoulder.addVectors(base, this.slide);
    dir.set(side * profile.poleOut, profile.poleUp, profile.poleForward).transformDirection(world);
    solveTwoBoneIk(this.shoulder, target, dir, upperLength, lowerLength, this.elbow, this.wrist);
  }

  reset(): void {
    this.slide.set(0, 0, 0);
  }

  /** Keep the shoulder attached to the torso and round the elbow under the fur. */
  sample(base: Vector3, u: number, out: Vector3): Vector3 {
    const { upperLength, lowerLength } = PAW_IK_PROFILES[this.action];
    const armLength = (upperLength + lowerLength) * this.size;
    const distance = u * (this.shoulderTravel + armLength);
    if (distance < this.shoulderTravel) return out.lerpVectors(base, this.shoulder, distance / this.shoulderTravel);
    const t = (distance - this.shoulderTravel) / armLength;
    const v = 1 - t;
    return out.copy(this.shoulder).multiplyScalar(v * v)
      .addScaledVector(this.elbow, 2 * v * t).addScaledVector(this.wrist, t * t);
  }
}
