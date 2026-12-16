// node --test labyrinth/
import test from 'node:test';
import assert from 'node:assert/strict';
import { neutral, tiltFrom, newBall, step, turned, LEVEL as L } from './game.mjs';

const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) < e, `${a} is not within ${e} of ${b}`);
const rad = d => d * Math.PI / 180;
// What the phone feels, in its own axes: x right edge, y top edge, z out of the glass.
// back: top edge raised toward the reader. right: right edge lowered.
const held = (back, right = 0) => [-Math.sin(rad(right)), Math.sin(rad(back)) * Math.cos(rad(right)), Math.cos(rad(back)) * Math.cos(rad(right))].map(v => v * 9.81);

test('however it is held at the start counts as flat', () => {
  for (const back of [0, 30, 55]) {
    const t = tiltFrom(held(back), neutral(held(back), 0));
    near(t.right, 0); near(t.away, 0);
  }
});

test('lowering the right edge rolls right, raising the top rolls toward you', () => {
  const n = neutral(held(30), 0);
  assert.ok(tiltFrom(held(30, 10), n).right > 0.1);
  near(tiltFrom(held(40), n).away, -Math.sin(rad(10)));
  near(tiltFrom(held(20), n).away, Math.sin(rad(10)));
});

test('phones that report gravity upside down still work', () => {
  const flip = a => a.map(v => -v);
  const n = neutral(flip(held(30)), 0);
  assert.ok(tiltFrom(flip(held(30, 10)), n).right > 0.1);
  near(tiltFrom(flip(held(20)), n).away, Math.sin(rad(10)));
});

test('a screen turned sideways keeps right on the right', () => {
  // Turned a quarter to the left: the phone's top edge now points left.
  const n = neutral([0, 0, 9.81], 90);
  assert.ok(tiltFrom([0, 1.7, 9.66], n).right > 0.1);  // its bottom edge is the low side
  assert.ok(tiltFrom([-1.7, 0, 9.66], n).away > 0.1);  // its right edge is the far side
});

test('the ball rolls to the low side and cannot leave the table', () => {
  const b = newBall();
  for (let i = 0; i < 2400; i++) {
    step(b, { right: -0.5, away: 0.5 }, 1 / 240, { ...L, holes: [] });
    assert.ok(b.x >= L.ballR - 0.01 && b.y >= L.ballR - 0.01);
  }
  assert.ok(b.x < L.start[0] && b.y < L.start[1]);
});

test('the ball cannot be flung through a wall', () => {
  const b = newBall();
  b.x = 100; b.y = 60; b.vy = 5000;
  for (let i = 0; i < 480; i++) {
    step(b, { right: 0, away: -0.5 }, 1 / 240, { ...L, holes: [] });
    assert.ok(b.y < 123, `ball reached y=${b.y}`);
  }
});

test('holes swallow, home wins', () => {
  const at = ([x, y]) => Object.assign(newBall(), { x, y });
  assert.equal(step(at(L.holes[0]), { right: 0, away: 0 }, 1 / 240), 'fall');
  assert.equal(step(at(L.goal), { right: 0, away: 0 }, 1 / 240), 'win');
});

test('a fall goes back to the last checkpoint reached, not the start', () => {
  const b = newBall();
  [b.x, b.y] = L.checks[1];
  step(b, { right: 0, away: 0 }, 1 / 240);
  assert.equal(b.check, 1);
  const again = newBall(b.check);
  assert.deepEqual([again.x, again.y], L.checks[1]);
  [again.x, again.y] = L.checks[0];
  step(again, { right: 0, away: 0 }, 1 / 240);
  assert.equal(again.check, 1); // rolling backwards never loses one
});

test('the painted route is passable and visits every checkpoint', () => {
  assert.deepEqual(L.route[0], L.start);
  assert.deepEqual(L.route.at(-1), L.goal);
  for (const c of L.checks) assert.ok(L.route.some(p => p[0] === c[0] && p[1] === c[1]));
  for (let i = 1; i < L.route.length; i++) for (let t = 0; t <= 1; t += 0.02) {
    const [a, b] = [L.route[i - 1], L.route[i]];
    const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
    for (const [hx, hy] of L.holes) assert.ok(Math.hypot(x - hx, y - hy) > L.holeR + 14, `hole ${hx},${hy} near ${x},${y}`);
    for (const [wx, wy, w, h] of L.walls) {
      const dx = x - Math.max(wx, Math.min(x, wx + w)), dy = y - Math.max(wy, Math.min(y, wy + h));
      assert.ok(Math.hypot(dx, dy) > L.ballR + 6, `wall ${wx},${wy} near ${x},${y}`);
    }
  }
});

test('the sideways table is the same maze on its side', () => {
  const T = turned(L);
  assert.deepEqual([T.w, T.h], [L.h, L.w]);
  assert.deepEqual(turned(T), L);
  const b = newBall(-1, T);
  assert.deepEqual([b.x, b.y], [L.start[1], L.start[0]]);
  [b.x, b.y] = T.goal;
  assert.equal(step(b, { right: 0, away: 0 }, 1 / 240, T), 'win');
  const w = newBall(-1, T);
  w.x = 60; w.y = 100; w.vx = 5000;
  for (let i = 0; i < 480; i++) {
    step(w, { right: 0.5, away: 0 }, 1 / 240, { ...T, holes: [] });
    assert.ok(w.x < 123, `ball reached x=${w.x}`);
  }
});

test('a six degree lean crosses an aisle in about a second', () => {
  const b = newBall(-1, { ...L, holes: [] });
  let t = 0;
  while (b.x < L.start[0] + 100 && t < 5) { step(b, { right: Math.sin(rad(6)), away: 0 }, 1 / 240, { ...L, holes: [] }); t += 1 / 240; }
  assert.ok(t > 0.7 && t < 1.15, `took ${t.toFixed(2)}s`);
});
