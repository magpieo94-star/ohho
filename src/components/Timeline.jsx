import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

// The year bar above the carousel: a thin ruler that runs over the cards,
// with graduations that slide past as the carousel turns, like a dial, and
// the date (year.month) of the centre card rolling into place above the fixed centre mark.
//
// The carousel bends its picture through a lens; the ruler is drawn through
// the same lens maths (mirrored from FlexCarousel's lens shader), so it curves
// exactly with the cards. The carousel calls draw() with every frame it draws.
//
// The graduations answer the cursor the way React Bits' LineSidebar answers
// it: those within reach of the pointer grow longer and brighter and take on
// the colour of the project beneath them, with a smooth falloff, eased over
// ~100 ms. At rest everything keeps the bar's sky blue.

const GAP_SHARE = 0.17; // ruler height above the cards, as a share of a card's height
const MIN_GAP = 22;
const TICK_SPACING = 10; // px between graduations
const MINOR_TICK = 4;
const CARD_TICK = 9;
const STEP = 6; // px between samples along the bent line
const SKY = [175, 210, 230];
const PROXIMITY_RADIUS = 100; // px along the bar within which the cursor reaches a mark
const SMOOTHING = 100; // ms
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
  // the pointer's reach, eased: where it is along the bar and how present it is
  const motion = useRef({ x: 0, aimX: 0, on: 0, aimOn: 0, raf: 0, last: 0 });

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
      const mo = motion.current;
      const colors = colorsRef.current;
      const near = x => mo.on * falloff(Math.max(0, 1 - Math.abs(x - mo.x) / PROXIMITY_RADIUS));
      const cardX = [];
      for (let i = 0; i < f.centers.length; i++) cardX[i] = cx + wrap(f.centers[i] - f.pos, f.loop);
      // the project a point of the bar sits over: the nearest card centre
      const owner = x => {
        let best = 0;
        let bestDist = Infinity;
        for (let i = 0; i < cardX.length; i++) {
          const d = Math.abs(wrap(x - cardX[i], f.loop));
          if (d < bestDist) {
            bestDist = d;
            best = i;
          }
        }
        return best;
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
      const phase = ((f.pos % TICK_SPACING) + TICK_SPACING) % TICK_SPACING;
      for (let x = cx - phase - Math.ceil(cx / TICK_SPACING + 2) * TICK_SPACING; x < f.width + 20; x += TICK_SPACING) {
        const e = near(x);
        if (e < 0.002) tick(x, MINOR_TICK, 0.3);
        else tick(x, MINOR_TICK * (1 + e * MINOR_GROW), 0.3 + e * 0.6, colors[owner(x)] || SKY, e);
      }
      for (let i = 0; i < f.centers.length; i++) {
        for (let k = -2; k <= 2; k++) {
          const x = cardX[i] + k * f.loop;
          const e = near(x);
          tick(x, CARD_TICK * (1 + e * CARD_GROW), 0.75 + e * 0.25, colors[i] || SKY, e);
        }
      }

      // the fixed centre mark, and the year above it
      const centre = near(cx);
      const centreColor = colors[indexRef.current] || SKY;
      ctx.strokeStyle = mixInk(centreColor, centre, 0.9);
      ctx.beginPath();
      ctx.moveTo(cx, y0 - 16);
      ctx.lineTo(cx, y0 + CARD_TICK + 6);
      ctx.stroke();
      if (markRef.current) markRef.current.style.top = `${y0 - 18}px`;
      if (yearRef.current) yearRef.current.style.color = centre > 0.002 ? mixInk(centreColor, centre, 1) : '';

      // the card nearest the centre names the date
      let best = 0;
      let bestDist = Infinity;
      for (let i = 0; i < f.centers.length; i++) {
        const d = Math.abs(wrap(f.centers[i] - f.pos, f.loop));
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      }
      if (best !== indexRef.current) {
        indexRef.current = best;
        setIndex(best);
      }
    },
    []
  );

  // one loop eases the pointer's reach toward its aim, frame-rate
  // independent, and redraws the last carousel frame meanwhile
  const step = useCallback(
    now => {
      const mo = motion.current;
      const dt = Math.min((now - mo.last) / 1000, 0.05);
      mo.last = now;
      const k = 1 - Math.exp(-dt / (SMOOTHING / 1000));
      let moving = false;
      const ease = (value, aim) => {
        const next = value + (aim - value) * k;
        if (Math.abs(aim - next) < 0.0015) return aim;
        moving = true;
        return next;
      };
      mo.on = ease(mo.on, mo.aimOn);
      mo.x = mo.on < 0.002 ? mo.aimX : mo.x + (mo.aimX - mo.x) * k;
      if (Math.abs(mo.aimX - mo.x) > 0.5) moving = true;
      if (frameRef.current) paint(frameRef.current);
      mo.raf = moving ? requestAnimationFrame(step) : 0;
    },
    [paint]
  );

  const settle = useCallback(() => {
    const mo = motion.current;
    if (mo.raf) return;
    mo.last = performance.now();
    mo.raf = requestAnimationFrame(step);
  }, [step]);

  const draw = useCallback(
    f => {
      frameRef.current = f;
      paint(f);
    },
    [paint]
  );

  // the cursor's reach: only while it is over the carousel's stage
  useEffect(() => {
    const mo = motion.current;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const onMove = e => {
      const box = canvasRef.current?.getBoundingClientRect();
      if (!box) return;
      const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
      mo.aimX = e.clientX - box.left;
      mo.aimOn = inside && !reduced ? 1 : 0;
      settle();
    };
    const onLeave = e => {
      if (e.type === 'pointerup' && e.pointerType === 'mouse') return;
      mo.aimOn = 0;
      settle();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onLeave);
    window.addEventListener('pointercancel', onLeave);
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(mo.raf);
      mo.raf = 0;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onLeave);
      window.removeEventListener('pointercancel', onLeave);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, [settle]);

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
