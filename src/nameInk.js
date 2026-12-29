// The name on the start page: three words on black and nothing else, each
// drifting on its own slow waves (carried over from the first site), with the
// site's four colours mixing in the letters and spreading softly just round them.
//
// Each word is baked to a small canvas once; draw() only says where the words
// are now, so nothing but numbers has to reach the graphics card each frame.
//
// This is handed to LiquidEther as its `layer`. The liquid itself is never
// seen: it only bends the letters and stirs the colours in and round them.

const TEXT = 'OH HO JIN';
const WORDS = TEXT.split(' ');
const FONT = size => `200 ${size}px Inter, sans-serif`;
const SCALE = 0.7; // of the previous site's name
const SPREAD = 46 * SCALE; // px the outer words push apart
const DRIFT = 32 * SCALE; // px any word wanders up and down
export const ENTER_MS = 1500;

// periods that never line back up, so the drift never reads as a loop
const WAVE = [
  { sx: [0.00062, 0.00131, 0.00037], sy: [0.00094, 0.00049, 0.00173], ph: 0 },
  { sx: [0.00045, 0.00107, 0.00076], sy: [0.00068, 0.00149, 0.00031], ph: 2.1 },
  { sx: [0.00081, 0.00053, 0.00121], sy: [0.00127, 0.00073, 0.00098], ph: 4.3 }
];

const easeInOut = t => (1 - Math.cos(Math.PI * t)) / 2;
const lerp = (a, b, t) => a + (b - a) * t;
// The four accents as one ramp round the colour wheel: blue (200), purple,
// pink, yellow (408). Mixed along it, two colours meet in the one between them,
// never in grey or green. The accents share one saturation and lightness.
const RAMP = Array.from({ length: 9 }, (_, i) => {
  const h = (200 + 26 * i) % 360;
  const f = n => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (0.79 - 0.56 * 0.21 * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return `rgb(${f(0)},${f(8)},${f(4)})`;
});

function driftAt(i, clock, k) {
  const { sx, sy, ph } = WAVE[i];
  const dir = [-1, 0.35, 1][i];
  const x =
    0.62 * Math.sin(clock * sx[0] + ph) +
    0.26 * Math.sin(clock * sx[1] + ph * 1.7) +
    0.18 * Math.sin(clock * sx[2] - ph * 0.6);
  const y =
    0.55 * Math.sin(clock * sy[0] + ph * 1.3) +
    0.3 * Math.sin(clock * sy[1] - ph) +
    0.2 * Math.sin(clock * sy[2] + ph * 2.2);
  return [
    k * SPREAD * (x * (0.45 + 0.75 * Math.abs(dir)) + dir * 0.55 * Math.sin(clock * 0.00026 + ph)),
    k * DRIFT * y
  ];
}

export default function createNameInk({ visit = 0, reduced = false }) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let dpr = 1;
  let layout = null;
  let art = [];
  let clock = 0;
  let enter = null;
  let strokes = [];
  const off = WORDS.map(() => null);

  const build = (w, h) => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    // a narrow screen gets a larger name that wanders less
    const roam = Math.min(1, Math.max(0.45, w / 900));
    let size = SCALE * Math.min(Math.max(w * 0.11, Math.min(w * 0.15, 77)), 130);
    ctx.font = FONT(size);
    while (ctx.measureText(TEXT).width + SPREAD * roam * 2 > w * 0.94 && size > 10) {
      size -= 2;
      ctx.font = FONT(size);
    }
    const boxW = ctx.measureText(TEXT).width;
    const boxH = size * 1.24;
    const space = ctx.measureText(' ').width;
    const m = Math.ceil(size * 0.2);
    let run = 0;
    const words = WORDS.map(word => {
      const width = ctx.measureText(word).width;
      const x = run;
      run += width + space;
      return { word, width, x };
    });
    layer.scale = size / 91;
    layout = { w, h, size, roam, boxW, boxH, m, words, left: (w - boxW) / 2, top: (h - boxH) / 2 };

    art = words.map(({ word, width }) => {
      const aw = width + m * 2;
      const ah = boxH + m * 2;
      const c = document.createElement('canvas');
      c.width = Math.ceil(aw * dpr);
      c.height = Math.ceil(ah * dpr);
      const g = c.getContext('2d');
      g.scale(dpr, dpr);
      g.fillStyle = '#fff';
      g.textBaseline = 'middle';
      g.font = FONT(size);
      g.fillText(word, m, boxH / 2 + m);
      return { canvas: c, w: aw, h: ah };
    });
    layer.sprites = art.map(a => ({ ...a, x: 0, y: 0 }));
    layer.version += 1;
  };

  const layer = {
    canvas, // only used by paint()
    sprites: [], // where each word's canvas stands: { canvas, x, y, w, h }
    version: 0, // goes up when the words are baked anew
    alpha: 1,
    colors: RAMP,
    phase: visit * 1.9, // each visit opens on another part of the mix
    still: reduced,
    settle: 0, // 1 = all in the header's sky blue
    halo: reduced ? 0 : 0.6, // how much colour the letters give off
    bend: 1, // how far the liquid's currents carry the letters
    scale: 1, // the size of the patches of colour, with the name's

    resize(w, h) {
      if (!layout || layout.w !== w || layout.h !== h) build(w, h);
    },
    refont() {
      if (layout) build(layout.w, layout.h);
    },
    get box() {
      return layout;
    },
    // the name gathers back into line and flies to `rect`, the wordmark in
    // the portfolio's header
    enterTo(rect) {
      if (!enter) enter = { t: 0, rect };
    },
    takeStrokes() {
      const s = strokes;
      strokes = [];
      return s;
    },

    draw(dt) {
      if (!layout) return;
      const ms = reduced ? 0 : dt * 1000;
      clock += ms;
      const { left, top, m, size, roam, words, boxW, boxH, w, h } = layout;

      let gather = 0;
      let fly = 0;
      let alpha = 1;
      if (enter) {
        enter.t = Math.min(1, enter.t + (dt * 1000) / ENTER_MS);
        gather = easeInOut(Math.min(1, enter.t / 0.6));
        fly = reduced ? 0 : easeInOut(enter.t);
        alpha = 1 - Math.max(0, (enter.t - 0.8) / 0.2);
        layer.settle = easeInOut(enter.t);
        layer.halo = 0;
        layer.bend = 1 - easeInOut(Math.min(1, enter.t / 0.8));
      }

      strokes = [];
      words.forEach((word, i) => {
        if (reduced) {
          off[i] = [0, 0];
          return;
        }
        const d = driftAt(i, clock, roam);
        off[i] ??= d;
        const nx = d[0] * (1 - gather);
        const ny = d[1] * (1 - gather);
        const dx = nx - off[i][0];
        const dy = ny - off[i][1];
        if (ms > 0 && !enter) {
          const cx = left + word.x + word.width / 2 + nx;
          const cy = h - (top + boxH / 2 + ny);
          strokes.push({ from: [cx - dx, cy + dy], to: [cx, cy], radius: size * 0.85 });
        }
        off[i] = [nx, ny];
      });
      // on the way out the whole line shrinks and slides over to `rect`
      const cx = left + boxW / 2;
      const cy = top + boxH / 2;
      const r = enter?.rect;
      const scale = r ? lerp(1, r.width / boxW, fly) : 1;
      const tx = r ? lerp(cx, r.left + r.width / 2, fly) : cx;
      const ty = r ? lerp(cy, r.top + r.height / 2, fly) : cy;
      art.forEach((a, i) => {
        const sprite = layer.sprites[i];
        sprite.x = tx + (left + words[i].x - m + off[i][0] - cx) * scale;
        sprite.y = ty + (top - m + off[i][1] - cy) * scale;
        sprite.w = a.w * scale;
        sprite.h = a.h * scale;
      });

      layer.alpha = alpha;
    },

    // for browsers without WebGL2: the name alone, on its own canvas
    paint() {
      if (!layout) return;
      const width = Math.round(layout.w * dpr);
      const height = Math.round(layout.h * dpr);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, width, height);
      ctx.globalAlpha = layer.alpha;
      layer.sprites.forEach(s => ctx.drawImage(s.canvas, s.x * dpr, s.y * dpr, s.w * dpr, s.h * dpr));
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-in';
      const wash = ctx.createLinearGradient(0, 0, width, 0);
      for (let i = 0; i <= 12; i++) {
        const mix = 0.5 + 0.5 * Math.sin(i * 0.9 + clock * 0.0003 + layer.phase);
        wash.addColorStop(i / 12, RAMP[Math.round(mix * (1 - layer.settle) * (RAMP.length - 1))]);
      }
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, width, height);
    }
  };
  return layer;
}
