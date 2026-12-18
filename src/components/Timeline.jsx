import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

// The year bar above the carousel: a thin ruler that runs over the cards,
// with graduations that slide past as the carousel turns, like a dial, and
// the date (year.month) of the centre card rolling into place above the fixed centre mark.
//
// The carousel bends its picture through a lens; the ruler is drawn through
// the same lens maths (mirrored from FlexCarousel's lens shader), so it curves
// exactly with the cards. The carousel calls draw() with every frame it draws.
//
// The graduations move the way React Bits' LineSidebar moves its markers, but
// around the centre picture rather than the cursor: marks passing over the
// centre card grow longer and brighter and turn from the bar's sky blue to
// that project's colour, on a smooth falloff out to the card's edges. As the
// dial turns, each project's colour slides in under the centre mark.

const GAP_SHARE = 0.17; // ruler height above the cards, as a share of a card's height
const MIN_GAP = 22;
const TICK_SPACING = 10; // px between graduations
const MINOR_TICK = 4;
const CARD_TICK = 9;
const STEP = 6; // px between samples along the bent line
const SKY = [175, 210, 230];
const MIN_REACH = 60; // px either side of the centre, at the least, that the effect spans
const MINOR_GROW = 1.5; // a mark at full proximity is this much longer again
const CARD_GROW = 0.7;
const falloff = p => p * p * (3 - 2 * p); // LineSidebar's "smooth" curve

const rgb = hex => {
  const v = parseInt(String(hex || '').replace('#', ''), 16);
  return Number.isNaN(v) ? SKY : [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
const mixInk = (to, t, alpha) => {
  const c = SKY.map((a, i) => Math.round(a + (to[i] - a) * t));
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha.toFixed(3)})`;
};

const smoothstep = (a, b, v) => {
  const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const wrap = (value, size) => ((((value + size / 2) % size) + size) % size) - size / 2;

// How far the lens pulls the picture at an on-screen point (x, y), in the
// same terms as the shader: it shows the scene at (x + dx, y + dy).
function lensShift(x, y, f) {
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
function bend(sx, sy, f) {
  let x = sx;
  let y = sy;
  for (let i = 0; i < 8; i++) {
    const [dx, dy] = lensShift(x, y, f);
    x = sx - dx;
    y = sy - dy;
  }
  return [x, y];
}

const Reel = ({ digit }) => (
  <span className="timeline-digit">
    <span className="timeline-reel" style={{ transform: `translateY(${-Number(digit) * 10}%)` }}>
      {'0123456789'.split('').map(n => (
        <span key={n}>{n}</span>
      ))}
    </span>
  </span>
);

const Timeline = forwardRef(function Timeline({ labels, accents = [] }, ref) {
  const canvasRef = useRef(null);
  const markRef = useRef(null);
  const frameRef = useRef(null);
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const yearRef = useRef(null);
  const colorsRef = useRef([]);
  colorsRef.current = accents.map(rgb);

  const paint = useCallback(
    f => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(f.width * dpr);
      const h = Math.round(f.height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, f.width, f.height);

      // the ruler appears once the cards have risen, and steps aside while
      // a card is opened up close
      const shown = (f.introDone ? 1 : Math.min(Math.max(f.intro, 0), 1)) * (1 - f.focus);
      canvas.style.opacity = shown.toFixed(3);
      if (markRef.current) markRef.current.style.opacity = shown.toFixed(3);
      if (shown <= 0.001) return;

      const cx = f.width / 2;
      const y0 = f.homeY - f.cardH / 2 - Math.max(MIN_GAP, f.cardH * GAP_SHARE);
      const fade = x => {
        const d = Math.abs(x - cx) / (f.width / 2);
        return 1 - smoothstep(0.55, 1, d);
      };
      const ink = 'rgba(175, 210, 230, ALPHA)';
      const colors = colorsRef.current;
      const n = f.centers.length;
      const cardX = [];
      for (let i = 0; i < n; i++) cardX[i] = cx + wrap(f.centers[i] - f.pos, f.loop);

      // the card nearest the centre names the date, and sets the effect's reach
      let best = 0;
      for (let i = 1; i < n; i++) if (Math.abs(cardX[i] - cx) < Math.abs(cardX[best] - cx)) best = i;
      const reach = Math.max(MIN_REACH, ((f.widths && f.widths[best]) || 0) / 2);
      const near = x => falloff(Math.max(0, 1 - Math.abs(x - cx) / reach));

      // the colour at a point of the bar: its card's, blending into the next
      // card's across the gap between them
      const colorAt = x => {
        let left = -1;
        let right = -1;
        for (let i = 0; i < n; i++) {
          const d = wrap(cardX[i] - x, f.loop);
          if (d <= 0 && (left < 0 || d > wrap(cardX[left] - x, f.loop))) left = i;
          if (d >= 0 && (right < 0 || d < wrap(cardX[right] - x, f.loop))) right = i;
        }
        const a = colors[left] || SKY;
        const b = colors[right] || SKY;
        if (left < 0 || right < 0 || left === right) return left < 0 ? b : a;
        const from = wrap(cardX[left] - x, f.loop);
        const to = wrap(cardX[right] - x, f.loop);
        const t = smoothstep(0.35, 0.65, -from / (to - from));
        return a.map((v, i) => v + (b[i] - v) * t);
      };

      // the line itself, bent through the lens
      ctx.lineWidth = 1;
      for (let x = -STEP * 2; x < f.width + STEP * 2; x += STEP) {
        const [ax, ay] = bend(x, y0, f);
        const [bx, by] = bend(x + STEP, y0, f);
        ctx.strokeStyle = ink.replace('ALPHA', (0.5 * fade(x + STEP / 2)).toFixed(3));
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }

      // graduations that travel with the cards, like a dial being turned
      const tick = (x, len, alpha, color = SKY, effect = 0) => {
        if (x < -20 || x > f.width + 20) return;
        const [ax, ay] = bend(x, y0, f);
        const [bx, by] = bend(x, y0 + len, f);
        ctx.strokeStyle = mixInk(color, effect, alpha * fade(x));
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      };
      // the small marks are counted out from each card's own centre, half way
      // to its neighbours, so whichever card comes to rest in the middle has
      // its marks fall exactly on the centre mark and symmetric around it
      const minor = x => {
        if (x < -20 || x > f.width + 20) return;
        const e = near(x);
        if (e < 0.002) tick(x, MINOR_TICK, 0.3);
        else tick(x, MINOR_TICK * (1 + e * MINOR_GROW), 0.3 + e * 0.6, colorAt(x), e);
      };
      for (let i = 0; i < n; i++) {
        const prev = i > 0 ? f.centers[i - 1] : f.centers[n - 1] - f.loop;
        const next = i < n - 1 ? f.centers[i + 1] : f.centers[0] + f.loop;
        const toLeft = n > 1 ? (f.centers[i] - prev) / 2 : f.loop / 2;
        const toRight = n > 1 ? (next - f.centers[i]) / 2 : f.loop / 2;
        for (let k = -2; k <= 2; k++) {
          const c = cardX[i] + k * f.loop;
          if (c + toRight < -20 || c - toLeft > f.width + 20) continue;
          for (let d = TICK_SPACING; d < toRight - TICK_SPACING / 2; d += TICK_SPACING) minor(c + d);
          for (let d = TICK_SPACING; d <= toLeft - TICK_SPACING / 2; d += TICK_SPACING) minor(c - d);
        }
      }
      for (let i = 0; i < f.centers.length; i++) {
        for (let k = -2; k <= 2; k++) {
          const x = cardX[i] + k * f.loop;
          const e = near(x);
          tick(x, CARD_TICK * (1 + e * CARD_GROW), 0.75 + e * 0.25, colors[i] || SKY, e);
        }
      }

      // the fixed centre mark, and the date above it, in the centre's colour
      const centreColor = colorAt(cx);
      ctx.strokeStyle = mixInk(centreColor, 1, 0.9);
      ctx.beginPath();
      ctx.moveTo(cx, y0 - 16);
      ctx.lineTo(cx, y0 + CARD_TICK + 6);
      ctx.stroke();
      if (markRef.current) markRef.current.style.top = `${y0 - 18}px`;
      if (yearRef.current) yearRef.current.style.color = mixInk(centreColor, 1, 1);

      if (best !== indexRef.current) {
        indexRef.current = best;
        setIndex(best);
      }
    },
    []
  );

  const draw = useCallback(
    f => {
      frameRef.current = f;
      paint(f);
    },
    [paint]
  );

  useImperativeHandle(ref, () => ({ draw }), [draw]);

  // a resize redraws the last frame at the new size until the carousel
  // sends a fresh one
  useEffect(() => {
    const onResize = () => frameRef.current && draw(frameRef.current);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [draw]);

  const label = String(labels[index] ?? '');

  return (
    <div className="timeline" aria-hidden="true">
      <canvas ref={canvasRef} className="timeline-canvas" />
      <div ref={markRef} className="timeline-mark">
        <span ref={yearRef} className="timeline-year">
          {label.split('').map((ch, i) =>
            /\d/.test(ch) ? <Reel key={i} digit={ch} /> : (
              <span key={i} className="timeline-sep">
                {ch}
              </span>
            )
          )}
        </span>
      </div>
    </div>
  );
});

export default Timeline;
