// FlexCarousel's lens, mirrored from its shader, for everything that has to
// line up with the bent picture: the year bar, and what lies under a click.
// `f` is a frame as the carousel hands it to onFrame.

export const smoothstep = (a, b, v) => {
  const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

// How far the lens pulls the picture at an on-screen point (x, y), in the
// same terms as the shader: it shows the scene at (x + dx, y + dy).
export function lensShift(x, y, f) {
  const L = f.lens;
  if (!L.strength) return [0, 0];
  const relX = x - L.x;
  const relY = L.y - y; // the shader measures y upwards
  const ca = Math.cos(L.angle);
  const sa = Math.sin(L.angle);
  const lx = ca * relX + sa * relY;
  const ly = -sa * relX + ca * relY;
  const e = L.exponent;
  const kx = Math.max(Math.abs(lx) / L.halfW, 1e-5);
  const ky = Math.max(Math.abs(ly) / L.halfH, 1e-5);
  const nd = Math.pow(Math.pow(kx, e) + Math.pow(ky, e), 1 / e);
  const gx = (Math.pow(kx, e - 1) * Math.sign(lx)) / L.halfW * Math.pow(nd, 1 - e);
  const gy = (Math.pow(ky, e - 1) * Math.sign(ly)) / L.halfH * Math.pow(nd, 1 - e);
  const glen = Math.max(Math.hypot(gx, gy), 1e-6);
  const edge = (nd - 1) / glen;
  const ox = gx / glen;
  const oy = gy / glen;
  const nx = ca * ox - sa * oy;
  const ny = sa * ox + ca * oy;
  const ax = -ny;
  const ay = nx;
  const t = Math.min(Math.max((edge + L.inner) / (L.inner + L.outer), 0), 1);
  const ramp = t * t * t * (t * (t * 6 - 15) + 10);
  const slope = 16 * t * t * (1 - t) * (1 - t);
  const reachX = relX / (f.width * 0.5);
  const side = smoothstep(0.02, 0.3, Math.abs(reachX)) * (L.curl === 0 ? Math.sign(reachX) : L.curl);
  const lift = ramp * side * L.flow * L.strength;
  const swirl = side * slope * L.flow * L.strength * 0.35;
  const dx = -ax * ay * swirl;
  const dyUp = -lift - ay * ay * swirl;
  return [dx, -dyUp];
}

// Where on screen a point of the flat scene ends up once bent.
export function bend(sx, sy, f) {
  let x = sx;
  let y = sy;
  for (let i = 0; i < 8; i++) {
    const [dx, dy] = lensShift(x, y, f);
    x = sx - dx;
    y = sy - dy;
  }
  return [x, y];
}
