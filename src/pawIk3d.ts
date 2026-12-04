import { Vector3, type Matrix4 } from 'three';
import { PAW_IK_PROFILES, pawIkWeight, type PawIkAction } from './pawIkProfiles';
import { solveTwoBoneIk } from './pawIkSolver';

interface PawCurve {
  s: -1 | 1;
  shoulder: Vector3;
  c1: Vector3;
  c2: Vector3;
}

/** Shape the plush arm around a solved elbow while the action owns the paw's contact point. */
export class PawIkCurve {
  private readonly pole = new Vector3();
  private readonly elbow = new Vector3();
  private readonly reachableWrist = new Vector3();
  private readonly extraReach = new Vector3();
  private readonly targetControl = new Vector3();

  constructor(private readonly size = 1) {}

  apply(arm: PawCurve, wrist: Vector3, catWorld: Matrix4, action: PawIkAction, influence = 1): void {
    const weight = pawIkWeight(action, influence);
    if (weight <= 0.001) return;
    const profile = PAW_IK_PROFILES[action];
    this.pole.set(arm.s * profile.poleOut, profile.poleUp, profile.poleForward).transformDirection(catWorld);
    solveTwoBoneIk(arm.shoulder, wrist, this.pole, profile.upperLength * this.size, profile.lowerLength * this.size,
      this.elbow, this.reachableWrist);

    // Elevate the rounded shoulder/elbow/wrist quadratic to the tube's cubic.
    // Distribute any extra reach along the curve so distant keys still meet the paw.
    this.extraReach.subVectors(wrist, this.reachableWrist);
    this.targetControl.lerpVectors(arm.shoulder, this.elbow, 2 / 3).addScaledVector(this.extraReach, 1 / 3);
    arm.c1.lerp(this.targetControl, weight);
    this.targetControl.lerpVectors(this.reachableWrist, this.elbow, 2 / 3).addScaledVector(this.extraReach, 2 / 3);
    arm.c2.lerp(this.targetControl, weight);
  }
}
