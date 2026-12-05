import assert from 'node:assert/strict';
import test from 'node:test';
import { solveTwoBoneIk } from '../src/pawIkSolver.ts';

const origin = { x: 0, y: 0, z: 0 };
const up = { x: 0, y: 1, z: 0 };

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-7, `expected ${expected}, got ${actual}`);
}

function solve(root, target, hint, upper, lower) {
  const elbow = { ...origin };
  const wrist = { ...origin };
  solveTwoBoneIk(root, target, hint, upper, lower, elbow, wrist);
  near(distance(root, elbow), upper);
  near(distance(elbow, wrist), lower);
  return { elbow, wrist };
}

test('reaches a translated target and bends toward the requested side', () => {
  const root = { x: 2, y: 1, z: -2 };
  const target = { x: 3, y: 1, z: -2 };
  const { elbow, wrist } = solve(root, target, { x: 1, y: -3, z: 0 }, 1, 1);
  near(distance(wrist, target), 0);
  near(elbow.x, 2.5);
  near(elbow.y, 1 - Math.sqrt(0.75));
  near(elbow.z, -2);
});

test('clamps overextended and folded targets while retaining both segment lengths', () => {
  const far = solve(origin, { x: 3, y: 4, z: 0 }, up, 1, 0.5);
  near(distance(far.wrist, { x: 0.9, y: 1.2, z: 0 }), 0);
  const close = solve(origin, { x: 0, y: 0, z: 0.1 }, up, 0.25, 0.75);
  near(close.wrist.z, 0.5);
  near(close.elbow.z, -0.25);
});

test('fully folded, collinear and zero-length inputs yield finite poses', () => {
  const folded = solve(origin, origin, up, 0.5, 0.5);
  near(distance(origin, folded.wrist), 0);
  near(folded.elbow.y, 0.5);
  solve(origin, origin, origin, 0.3, 0.7);
  solve(origin, up, up, 1, 1);
  solve(origin, { x: 1, y: 0, z: 0 }, origin, 1, 1);
  solve(origin, up, origin, 0, 0);
  solve(origin, up, origin, 0, 0.5);
  solve(origin, up, origin, 0.5, 0);
});

test('mirroring the arm mirrors its solution in three dimensions', () => {
  const mirror = ({ x, y, z }) => ({ x: -x, y, z });
  const root = { x: 0.5, y: 1, z: 0.2 };
  const target = { x: 0.3, y: 0.4, z: 0.9 };
  const hint = { x: 0.7, y: -0.6, z: -0.5 };
  const right = solve(root, target, hint, 0.55, 0.6);
  const left = solve(mirror(root), mirror(target), mirror(hint), 0.55, 0.6);
  near(distance(left.elbow, mirror(right.elbow)), 0);
  near(distance(left.wrist, mirror(right.wrist)), 0);
});
