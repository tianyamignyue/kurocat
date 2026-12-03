import assert from 'node:assert/strict';
import test from 'node:test';
import { TailKeyIk } from '../src/tailKeyIk.ts';

const pts = coords => coords.map(([x, y, z]) => ({ x, y, z }));
const rest = pts([
  [0.56, 0.24, -0.14], [0.84, 0.16, -0.18], [1.10, 0.24, -0.20],
  [1.26, 0.42, -0.18], [1.36, 0.56, -0.16], [1.48, 0.62, -0.14],
]);
// The 87-key cat-facing Enter is to the left of the cat's right flank.
const enter = pts([
  [0.52, 0.22, -0.15], [0.88, 0.28, 0.07], [0.92, 0.30, 0.78],
  [0.30, 0.32, 0.98], [-0.15, 0.23, 1.01], [-0.38, 0.14, 0.98],
]);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const lengths = p => p.slice(1).map((point, i) => distance(point, p[i]));
const sum = v => v.reduce((a, b) => a + b, 0);

function assertRigid(output, original) {
  const expected = lengths(original);
  lengths(output).forEach((length, i) => {
    assert.ok(Math.abs(length - expected[i]) < 1e-8, `link ${i}: ${length} vs ${expected[i]}`);
  });
}

test('distant Enter is unreachable and the chain extends only to its rest length', () => {
  const output = structuredClone(enter);
  const solver = new TailKeyIk(rest);
  assert.equal(solver.canReach(output[0], output.at(-1)), false);
  solver.solve(output);
  assert.deepEqual(output[0], enter[0]);
  assert.ok(Math.abs(distance(output[0], output.at(-1)) - solver.totalLength) < 1e-8);
  assert.ok(Math.abs(distance(output.at(-1), enter.at(-1)) -
    (distance(enter[0], enter.at(-1)) - sum(lengths(rest)))) < 1e-8);
  assertRigid(output, rest);
});

test('reachable bent path preserves contact and every segment at intermediate poses', () => {
  const solver = new TailKeyIk(rest);
  const poses = pts([[0.56, 0.24, -0.14], [0.83, 0.28, -0.09], [1.04, 0.29, 0.12],
    [0.98, 0.28, 0.37], [0.93, 0.22, 0.56], [0.87, 0.17, 0.69]]);
  for (let frame = 0; frame <= 20; frame++) {
    const u = frame / 20;
    const output = rest.map((p, i) => ({
      x: p.x + (poses[i].x - p.x) * u,
      y: p.y + (poses[i].y - p.y) * u,
      z: p.z + (poses[i].z - p.z) * u,
    }));
    const goal = { ...output.at(-1) };
    assert.ok(solver.canReach(output[0], goal));
    solver.solve(output);
    assert.ok(distance(output.at(-1), goal) < 1e-8);
    assert.ok(output[1].x > output[0].x);
    assertRigid(output, rest);
  }
});

test('collapsed and collinear hints fold without collapsing links; inner reach limit is honored', () => {
  const same = rest.map(() => ({ x: 1, y: 2, z: 3 }));
  new TailKeyIk(rest).solve(same);
  assertRigid(same, rest);
  assert.ok(distance(same[0], same.at(-1)) < 1e-8);

  const asym = pts([[0,0,0], [4,0,0], [5,0,0], [6,0,0]]);
  const short = asym.map(() => ({ x: 0, y: 0, z: 0 }));
  const solver = new TailKeyIk(asym);
  assert.equal(solver.canReach(short[0], short.at(-1)), false);
  solver.solve(short);
  assertRigid(short, asym);
  assert.ok(Math.abs(distance(short[0], short.at(-1)) - 2) < 1e-8);
});
