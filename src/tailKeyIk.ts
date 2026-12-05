import { solveTwoBoneIk, type IkVector } from './pawIkSolver.ts';

function distance(a: IkVector, b: IkVector): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/** Fixed-length links. The guide defines the bend plane and how much curl
 * remains past each joint. Both the contact test and the solve use rest lengths. */
export class TailKeyIk {
  readonly totalLength: number;
  private readonly links: number[];
  private readonly minReach: number[];
  private readonly maxReach: number[];
  private readonly guideArc: number[];
  private readonly goal = { x: 0, y: 0, z: 0 };
  private readonly bend = { x: 0, y: 0, z: 0 };
  private readonly tip = { x: 0, y: 0, z: 0 };

  constructor(rest: readonly IkVector[]) {
    this.links = rest.slice(1).map((p, i) => distance(rest[i], p));
    if (this.links.length < 2 || this.links.some(v => !Number.isFinite(v) || v <= 0)) {
      throw new Error('Tail IK requires at least two nonzero links');
    }
    this.maxReach = new Array(rest.length).fill(0);
    this.minReach = new Array(rest.length).fill(0);
    this.guideArc = new Array(rest.length).fill(0);
    let longest = 0;
    for (let i = this.links.length - 1; i >= 0; i--) {
      longest = Math.max(longest, this.links[i]);
      this.maxReach[i] = this.maxReach[i + 1] + this.links[i];
      this.minReach[i] = Math.max(0, 2 * longest - this.maxReach[i]);
    }
    this.totalLength = this.maxReach[0];
  }

  canReach(root: IkVector, target: IkVector): boolean {
    const d = distance(root, target);
    const tolerance = this.totalLength * 1e-9;
    return d >= this.minReach[0] - tolerance && d <= this.totalLength + tolerance;
  }

  /** The first point is anchored. All other points are replaced by solved joints,
   * including the nearest reachable tip if the animated goal is out of range. */
  solve(points: readonly IkVector[]): void {
    const last = this.links.length;
    if (points.length !== last + 1) throw new Error('Tail IK guide and rest pose must have the same joint count');
    const root = points[0], requested = points[last];
    const reach = distance(root, requested);
    const clamped = Math.max(this.minReach[0], Math.min(this.totalLength, reach));
    const { goal, bend, tip } = this;
    const scale = reach > 0 ? clamped / reach : 0;
    goal.x = root.x + (reach > 0 ? (requested.x - root.x) * scale : clamped);
    goal.y = root.y + (requested.y - root.y) * scale;
    goal.z = root.z + (requested.z - root.z) * scale;

    for (let i = last - 1; i >= 0; i--) {
      this.guideArc[i] = this.guideArc[i + 1] + distance(points[i], points[i + 1]);
    }
    for (let i = 0; i < last - 1; i++) {
      const anchor = points[i], joint = points[i + 1];
      const link = this.links[i];
      const d = distance(anchor, goal);
      // The suffix behaves as a virtual second bone. Its chord-to-arc ratio
      // follows the guide, bounded by both the suffix and triangle inequalities.
      const arc = this.guideArc[i + 1];
      const ratio = arc > 0 ? distance(joint, requested) / arc : 0;
      const min = Math.max(this.minReach[i + 1], Math.abs(d - link));
      const max = Math.min(this.maxReach[i + 1], d + link);
      const chord = Math.max(min, Math.min(max, ratio * this.maxReach[i + 1]));
      bend.x = joint.x - anchor.x;
      bend.y = joint.y - anchor.y;
      bend.z = joint.z - anchor.z;
      solveTwoBoneIk(anchor, goal, bend, link, chord, joint, tip);
    }
    requested.x = tip.x;
    requested.y = tip.y;
    requested.z = tip.z;
  }
}
