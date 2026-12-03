export interface IkVector {
  x: number;
  y: number;
  z: number;
}

/**
 * Solve a two-segment arm in a single coordinate space. The bend direction
 * points toward the desired side of the elbow. The wrist stops at the nearest
 * reachable point. Callers supply two distinct output vectors for frame reuse.
 */
export function solveTwoBoneIk(
  shoulder: Readonly<IkVector>,
  target: Readonly<IkVector>,
  bendDirection: Readonly<IkVector>,
  upperLength: number,
  lowerLength: number,
  elbow: IkVector,
  wrist: IkVector,
): void {
  const upper = Math.max(0, upperLength);
  const lower = Math.max(0, lowerLength);
  const dx = target.x - shoulder.x;
  const dy = target.y - shoulder.y;
  const dz = target.z - shoulder.z;
  const distance = Math.hypot(dx, dy, dz);
  let bx = bendDirection.x;
  let by = bendDirection.y;
  let bz = bendDirection.z;
  const bendLength = Math.hypot(bx, by, bz);

  if (distance === 0) {
    // Fully folded at the shoulder. The longer segment determines the wrist offset.
    bx = bendLength > 0 ? bx / bendLength : 0;
    by = bendLength > 0 ? by / bendLength : -1;
    bz = bendLength > 0 ? bz / bendLength : 0;
    elbow.x = shoulder.x + upper * bx;
    elbow.y = shoulder.y + upper * by;
    elbow.z = shoulder.z + upper * bz;
    wrist.x = shoulder.x + (upper - lower) * bx;
    wrist.y = shoulder.y + (upper - lower) * by;
    wrist.z = shoulder.z + (upper - lower) * bz;
    return;
  }

  const ax = dx / distance;
  const ay = dy / distance;
  const az = dz / distance;
  const reach = Math.max(Math.abs(upper - lower), Math.min(upper + lower, distance));
  // A parallel bend hint has no component in the bend plane. Pick a stable
  // perpendicular using Y or Z, so mirrored left/right targets stay symmetric.
  const dot = ax * bx + ay * by + az * bz;
  bx -= ax * dot;
  by -= ay * dot;
  bz -= az * dot;
  let perpendicular = Math.hypot(bx, by, bz);
  if (perpendicular <= 1e-6 * bendLength) {
    if (Math.abs(ay) < 0.8) {
      bx = -ay * ax;
      by = 1 - ay * ay;
      bz = -ay * az;
    } else {
      bx = -az * ax;
      by = -az * ay;
      bz = 1 - az * az;
    }
    perpendicular = Math.hypot(bx, by, bz);
  }

  // Law of cosines, with the difference of squares factored to preserve
  // precision for short reaches with nearly equal segment lengths.
  const along = reach > 0 ? 0.5 * (reach + (upper - lower) * (upper + lower) / reach) : 0;
  const across = Math.sqrt(Math.max(0, (upper - along) * (upper + along))) / perpendicular;
  elbow.x = shoulder.x + ax * along + bx * across;
  elbow.y = shoulder.y + ay * along + by * across;
  elbow.z = shoulder.z + az * along + bz * across;
  wrist.x = shoulder.x + ax * reach;
  wrist.y = shoulder.y + ay * reach;
  wrist.z = shoulder.z + az * reach;
}
