export interface PawIkProfile {
  /** Rest lengths in the cat's scene units, from shoulder to elbow to wrist. */
  readonly upperLength: number;
  readonly lowerLength: number;
  /** Elbow bend direction in cat space. Mirror poleOut for the left paw. */
  readonly poleOut: number;
  readonly poleUp: number;
  readonly poleForward: number;
  /** Blend from the existing soft arm curve toward the solved elbow. */
  readonly weight: number;
}

// Both paws keep the same proportions as they switch between actions.
const limb = { upperLength: 0.59, lowerLength: 0.55 };

export const PAW_IK_PROFILES = {
  keyboard: { ...limb, poleOut: 0.90, poleUp: 0.10, poleForward: 0.30, weight: 0.68 },
  mouse: { ...limb, poleOut: 0.70, poleUp: -0.25, poleForward: 0.35, weight: 0.60 },
  point: { ...limb, poleOut: 0.75, poleUp: -0.55, poleForward: 0.25, weight: 0.80 },
  sweep: { ...limb, poleOut: 0.90, poleUp: -0.30, poleForward: 0.45, weight: 0.60 },
  rodGrip: { ...limb, poleOut: 0.85, poleUp: -0.55, poleForward: 0.20, weight: 0.72 },
  reelGrip: { ...limb, poleOut: 0.70, poleUp: -0.35, poleForward: 0.45, weight: 0.65 },
  catchHold: { ...limb, poleOut: 0.95, poleUp: -0.25, poleForward: 0.30, weight: 0.55 },
} as const satisfies Record<string, PawIkProfile>;

export type PawIkAction = keyof typeof PAW_IK_PROFILES;

export function pawIkWeight(action: PawIkAction, influence = 1): number {
  return PAW_IK_PROFILES[action].weight * Math.max(0, Math.min(1, influence));
}
