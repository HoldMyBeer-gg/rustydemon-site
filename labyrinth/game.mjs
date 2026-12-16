// Tilt math and ball physics for the labyrinth. No DOM, so node can test it.

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };

// Remembers how the phone is held right now and calls that flat.
// a: acceleration including gravity. angle: screen.orientation.angle.
export function neutral(a, angle) {
  const sign = a[2] < 0 ? -1 : 1; // iPhones report gravity the other way up
  const level = unit(a.map(v => v * sign));
  const t = angle * Math.PI / 180, edge = [Math.cos(t), -Math.sin(t), 0]; // the reader's right
  const k = dot(edge, level), right = unit(edge.map((v, i) => v - k * level[i]));
  return { sign, right, away: cross(level, right) };
}

export function tiltFrom(a, n) {
  const up = unit(a.map(v => v * n.sign));
  return { right: -dot(up, n.right), away: -dot(up, n.away) };
}

export const LEVEL = {
  w: 400, h: 640, ballR: 13, holeR: 18,
  start: [45, 60], goal: [350, 580],
  checks: [[345, 190], [55, 320], [345, 448], [55, 570]],
  walls: [[0, 123, 300, 10], [100, 251, 300, 10], [0, 379, 300, 10], [100, 507, 300, 10]],
  holes: [[150, 98], [235, 25], [250, 160], [140, 225], [150, 352], [260, 288],
          [270, 416], [180, 482], [85, 416], [160, 610], [250, 545]],
  route: [[45, 60], [150, 55], [235, 72], [345, 65], [350, 128], [345, 190], [250, 208], [140, 178],
          [55, 190], [50, 256], [55, 320], [150, 302], [260, 338], [345, 320], [350, 384], [345, 448],
          [270, 464], [180, 434], [85, 464], [50, 512], [55, 570], [160, 560], [250, 592], [350, 580]],
};

// The same maze laid on its side, for a phone held in both hands.
export const turned = L => ({
  ...L, w: L.h, h: L.w,
  start: [...L.start].reverse(), goal: [...L.goal].reverse(),
  checks: L.checks.map(([x, y]) => [y, x]), holes: L.holes.map(([x, y]) => [y, x]), route: L.route.map(([x, y]) => [y, x]),
  walls: L.walls.map(([x, y, w, h]) => [y, x, h, w]),
});

const PULL = 1300, DRAG = 0.9, BOUNCE = 0.35, TOP_SPEED = 900, LEAN = 0.5;

// check: the last checkpoint reached, or -1 for the very start.
export function newBall(check = -1, L = LEVEL) {
  const [x, y] = check < 0 ? L.start : L.checks[check];
  return { x, y, vx: 0, vy: 0, knock: 0, check };
}

// One small time step. Returns 'fall', 'win' or null.
export function step(b, tilt, dt, L = LEVEL) {
  const lean = v => Math.max(-LEAN, Math.min(LEAN, v)), fade = Math.exp(-DRAG * dt);
  b.vx = (b.vx + PULL * lean(tilt.right) * dt) * fade;
  b.vy = (b.vy - PULL * lean(tilt.away) * dt) * fade;
  const v = Math.hypot(b.vx, b.vy);
  if (v > TOP_SPEED) { b.vx *= TOP_SPEED / v; b.vy *= TOP_SPEED / v; }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.knock = 0;

  const hit = (nx, ny, depth) => {
    b.x += nx * depth;
    b.y += ny * depth;
    const into = b.vx * nx + b.vy * ny;
    if (into >= 0) return;
    b.vx -= (1 + BOUNCE) * into * nx;
    b.vy -= (1 + BOUNCE) * into * ny;
    b.knock = Math.max(b.knock, -into);
  };
  for (const [x, y, w, h] of L.walls) {
    const dx = b.x - Math.max(x, Math.min(b.x, x + w)), dy = b.y - Math.max(y, Math.min(b.y, y + h));
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < L.ballR) hit(dx / d, dy / d, L.ballR - d);
  }
  if (b.x < L.ballR) hit(1, 0, L.ballR - b.x);
  if (b.x > L.w - L.ballR) hit(-1, 0, b.x - L.w + L.ballR);
  if (b.y < L.ballR) hit(0, 1, L.ballR - b.y);
  if (b.y > L.h - L.ballR) hit(0, -1, b.y - L.h + L.ballR);

  const near = ([x, y], r) => Math.hypot(b.x - x, b.y - y) < r;
  L.checks.forEach((c, i) => { if (i > b.check && near(c, 40)) b.check = i; });
  if (L.holes.some(h => near(h, L.holeR))) return 'fall';
  return near(L.goal, 22) ? 'win' : null;
}
