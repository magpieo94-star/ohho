// The name on the start page, carried over from the previous site: three
// words, each drifting on its own waves. They are drawn white and tinted at
// the end, so their colour can glide through the site's four hues for free.
//
// Each word is baked to a small canvas once; draw() only says where the words
// are now, so nothing but numbers has to reach the graphics card each frame.
//
// This is handed to LiquidEther as its `layer`: the liquid wears the same
// colours, the words stir it as they move, its currents bend the letters, and
// ink bleeds from them into the liquid and is carried off by it (`ink` says how
// much), more while the words travel and less when they hang.

const TEXT = 'OH HO JIN';
const WORDS = TEXT.split(' ');
const FONT = size => `100 ${size}px Inter, sans-serif`;
const SCALE = 0.49; // of the previous site's name
const SPREAD = 46 * SCALE; // px the outer words push apart
const DRIFT = 42 * SCALE; // px any word wanders up and down
const HOLD_MS = 5000; // each colour rests, then
const FADE_MS = 2600; // glides into the next
export const ENTER_MS = 1500;

// periods that never line back up, so the drift never reads as a loop
const WAVE = [
  { sx: [0.00062, 0.00131, 0.00037], sy: [0.00094, 0.00049, 0.00173], ph: 0 },
  { sx: [0.00045, 0.00107, 0.00076], sy: [0.00068, 0.00149, 0.00031], ph: 2.1 },
  { sx: [0.00081, 0.00053, 0.00121], sy: [0.00127, 0.00073, 0.00098], ph: 4.3 }
];

const easeInOut = t => (1 - Math.cos(Math.PI * t)) / 2;
const lerp = (a, b, t) => a + (b - a) * t;
// Blending the hues as plain RGB turns grey half way, so they are blended round
// the colour wheel, from blue (200) through purple and pink to yellow (408),
// never through green. The site's accents share one saturation and lightness.
const HUES = [200, 360, 282, 408]; // ACCENTS, as unwrapped hue angles
const css = h => `hsl(${(h % 360).toFixed(1)}, 52%, 79%)`;
const rgb = h => {
  const f = n => {
    const k = (n + (h % 360) / 30) % 12;
    return Math.round(255 * (0.79 - 0.52 * 0.21 * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return `rgb(${f(0)},${f(8)},${f(4)})`;
};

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

export default function createNameInk({ hue = 0, reduced = false, onColor }) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let dpr = 1;
  let layout = null;
  let art = [];
  let clock = 0;
  let trail = 0;
  let enter = null;
  let strokes = [];
  let shownColor = '';
  const off = WORDS.map(() => null);

  const build = (w, h) => {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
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
    const m = Math.max(60, size * 0.5);
    let run = 0;
    const words = WORDS.map(word => {
      const width = ctx.measureText(word).width;
      const x = run;
      run += width + space;
      return { word, width, x };
    });
    layer.inkScale = size / 91;
    layout = { w, h, size, roam, boxW, boxH, m, words, left: (w - boxW) / 2, top: (h - boxH) / 2 };

    // Each word baked once, softened. Only its shadow is drawn (the word itself
    // lies outside the canvas): Safari has no canvas `filter` to blur with.
    art = words.map(({ word, width }) => {
      const aw = width + m * 2;
      const ah = boxH + m * 2;
      const c = document.createElement('canvas');
      c.width = Math.ceil(aw * dpr);
      c.height = Math.ceil(ah * dpr);
      const g = c.getContext('2d');
      g.scale(dpr, dpr);
      g.textBaseline = 'middle';
      g.font = FONT(size);
      g.shadowOffsetX = c.width * 2;
      const soften = (blur, alpha) => {
        g.shadowBlur = blur * dpr;
        g.shadowColor = `rgba(255, 255, 255, ${alpha})`;
        g.fillText(word, m - (c.width * 2) / dpr, boxH / 2 + m);
      };
      soften(size * 0.3, 0.5);
      soften(size * 0.09, 0.6);
      soften(Math.max(1.6, size * 0.022), 1);
      soften(Math.max(1.6, size * 0.022), 0.6);
      return { canvas: c, w: aw, h: ah };
    });
    layer.sprites = art.map(a => ({ ...a, x: 0, y: 0 }));
    layer.version += 1;
  };

  const colorsAt = () => {
    const span = HOLD_MS + FADE_MS;
    const at = reduced ? 0 : clock / span;
    const i = hue + Math.floor(at);
    const k = easeInOut(Math.max(0, ((at % 1) * span - HOLD_MS) / FADE_MS));
    const pick = n => HUES[n % HUES.length];
    const mix = (a, b) => lerp(a, b, k);
    return [mix(pick(i), pick(i + 1)), mix(pick(i + 1), pick(i + 2))];
  };

  const layer = {
    canvas, // only used by paint()
    sprites: [], // where each word's canvas stands: { canvas, x, y, w, h }
    version: 0, // goes up when the words are baked anew
    alpha: 1,
    colors: [rgb(HUES[hue % 4])],
    fluid: 1, // how visible the liquid is
    bend: 1, // how far its currents carry the letters
    ink: 0, // how strongly the letters bleed
    inkScale: 1, // px size of the ink's own eddies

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
        layer.fluid = 1 - easeInOut(Math.min(1, enter.t / 0.8));
        layer.bend = layer.fluid;
      }

      let speed = 0;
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
        speed += Math.abs(dx) + Math.abs(dy);
        if (ms > 0 && !enter) {
          const cx = left + word.x + word.width / 2 + nx;
          const cy = h - (top + boxH / 2 + ny);
          strokes.push({ from: [cx - dx, cy + dy], to: [cx, cy], radius: size * 0.85 });
        }
        off[i] = [nx, ny];
      });
      if (ms > 0) {
        const full = (SPREAD * 0.001 + DRIFT * 0.0011) * roam * WORDS.length;
        const target = enter ? Math.sin(Math.PI * enter.t) : Math.min(1, speed / ms / full);
        trail += (target - trail) * (1 - Math.pow(0.94, ms / 16.7));
      }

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
      layer.ink = reduced ? 0 : (0.45 + 0.4 * trail) * alpha;
      const [ink, next] = colorsAt();
      layer.colors = [rgb(ink), rgb(ink), rgb(next)];
      if (shownColor !== css(ink)) {
        shownColor = css(ink);
        onColor?.(shownColor);
      }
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
      ctx.fillStyle = shownColor;
      ctx.fillRect(0, 0, width, height);
    }
  };
  return layer;
}
