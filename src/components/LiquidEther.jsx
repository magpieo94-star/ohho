'use client';

// From React Bits (LiquidEther, JS-CSS), with these additions:
// - a `layer`: small canvases that float in the liquid. Its currents bend them
//   and mix their colours, which spread a little way round them. Nothing else
//   of the liquid is shown (see nameInk.js);
// - `onUnsupported`, called when there is no WebGL2;
// - a lower resolution where frames come too slowly;
// - the WebGL context is given back on unmount, as a page may only have a few.

import { useEffect, useRef, useState } from 'react';
import './LiquidEther.css';

const PIXEL_BUDGET = 2.4e6;
const LAYER_PIXEL_BUDGET = 6e6; // only the part round the layer is drawn, so it can be sharper
const LAYER_REACH = 100; // px round the layer its colour may spread, at scale 1
const HALO_HALF_LIFE = 0.95; // seconds
const MAX_CELLS = 140000;
const MAX_MIX_CELLS = 220000;
const MIX_FOLLOW = 1.8; // seconds for stirred colours to find their pattern again
const MIX_SPREAD = 46; // how fast colours run into each other, px² a second
const PRESSURE_STEPS = 32;
const PALETTE_SIZE = 256;

const VERTEX = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vUv = corners[gl_VertexID] * 0.5 + 0.5;
  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);
}`;

const SPRITE_VERTEX = `#version 300 es
uniform vec4 uRect;
out vec2 vUv;
void main() {
  vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 p = uRect.xy + vUv * uRect.zw;
  gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
}`;

const SPRITE = `#version 300 es
precision highp float;
uniform sampler2D uSprite;
uniform float uAlpha;
in vec2 vUv;
out vec4 fragColor;
void main() {
  fragColor = vec4(texture(uSprite, vUv).a * uAlpha);
}`;

const HEADER = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 fragColor;
uniform vec2 uTexel;
`;

const SPLAT = `${HEADER}
uniform sampler2D uVelocity;
uniform vec2 uSize;
uniform vec4 uSegment;
uniform vec2 uForce;
uniform float uRadius;

float segment(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
  return length(p - a - ab * t);
}

void main() {
  float d = segment(vUv * uSize, uSegment.xy, uSegment.zw) / uRadius;
  vec2 velocity = texture(uVelocity, vUv).xy + uForce * exp(-d * d * 6.0);
  fragColor = vec4(velocity, 0.0, 1.0);
}`;

const SMOOTH = `${HEADER}
uniform sampler2D uVelocity;
uniform float uAmount;

void main() {
  vec2 center = texture(uVelocity, vUv).xy;
  vec2 around =
    texture(uVelocity, vUv - vec2(uTexel.x, 0.0)).xy +
    texture(uVelocity, vUv + vec2(uTexel.x, 0.0)).xy +
    texture(uVelocity, vUv - vec2(0.0, uTexel.y)).xy +
    texture(uVelocity, vUv + vec2(0.0, uTexel.y)).xy;
  fragColor = vec4(mix(center, around * 0.25, uAmount), 0.0, 1.0);
}`;

const DIVERGENCE = `${HEADER}
uniform sampler2D uVelocity;
uniform float uWalls;

void main() {
  vec2 center = texture(uVelocity, vUv).xy;
  float left = texture(uVelocity, vUv - vec2(uTexel.x, 0.0)).x;
  float right = texture(uVelocity, vUv + vec2(uTexel.x, 0.0)).x;
  float down = texture(uVelocity, vUv - vec2(0.0, uTexel.y)).y;
  float up = texture(uVelocity, vUv + vec2(0.0, uTexel.y)).y;
  float edge = uWalls > 0.5 ? -1.0 : 0.0;
  if (vUv.x - uTexel.x < 0.0) left = edge * center.x;
  if (vUv.x + uTexel.x > 1.0) right = edge * center.x;
  if (vUv.y - uTexel.y < 0.0) down = edge * center.y;
  if (vUv.y + uTexel.y > 1.0) up = edge * center.y;
  fragColor = vec4(0.5 * (right - left + up - down), 0.0, 0.0, 1.0);
}`;

const EDGE = `
uniform float uWalls;

float pressureAt(sampler2D field, vec2 uv) {
  vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
  return texture(field, uv).x * mix(inside.x * inside.y, 1.0, uWalls);
}
`;

const PRESSURE = `${HEADER}
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
${EDGE}
void main() {
  vec2 reach = uTexel * 2.0;
  float sum =
    pressureAt(uPressure, vUv - vec2(reach.x, 0.0)) +
    pressureAt(uPressure, vUv + vec2(reach.x, 0.0)) +
    pressureAt(uPressure, vUv - vec2(0.0, reach.y)) +
    pressureAt(uPressure, vUv + vec2(0.0, reach.y));
  fragColor = vec4(sum * 0.25 - texture(uDivergence, vUv).x, 0.0, 0.0, 1.0);
}`;

const PROJECT = `${HEADER}
uniform sampler2D uPressure;
uniform sampler2D uVelocity;
${EDGE}
void main() {
  float left = pressureAt(uPressure, vUv - vec2(uTexel.x, 0.0));
  float right = pressureAt(uPressure, vUv + vec2(uTexel.x, 0.0));
  float down = pressureAt(uPressure, vUv - vec2(0.0, uTexel.y));
  float up = pressureAt(uPressure, vUv + vec2(0.0, uTexel.y));
  vec2 velocity = texture(uVelocity, vUv).xy - 0.5 * vec2(right - left, up - down);
  fragColor = vec4(velocity, 0.0, 1.0);
}`;

const ADVECT = `${HEADER}
uniform sampler2D uVelocity;
uniform vec2 uStep;
uniform float uKeep;
uniform float uWalls;

vec2 at(vec2 uv) {
  vec2 outside = max(-uv, uv - 1.0) / uTexel;
  float open = clamp(1.0 - max(outside.x, outside.y) / 1.5, 0.0, 1.0);
  return texture(uVelocity, uv).xy * mix(open, 1.0, uWalls);
}

void main() {
  vec2 start = vUv - at(vUv) * uStep;
  vec2 back = start + at(start) * uStep;
  vec2 corrected = vUv - (back - vUv) * 0.5;
  vec2 origin = corrected - at(corrected) * uStep;
  vec2 a = at(origin + vec2(-0.5, -0.5) * uTexel);
  vec2 b = at(origin + vec2(0.5, -0.5) * uTexel);
  vec2 c = at(origin + vec2(-0.5, 0.5) * uTexel);
  vec2 d = at(origin + vec2(0.5, 0.5) * uTexel);
  vec2 velocity = clamp(at(origin), min(min(a, b), min(c, d)), max(max(a, b), max(c, d)));
  fragColor = vec4(velocity * uKeep, 0.0, 1.0);
}`;

// The colour of the layer at every point, as a place (0 to 1) along the
// palette. It heads slowly for a drifting marbled pattern, while the liquid
// carries it about and neighbouring colours run into each other.
// The second channel is the colour the layer gives off: it leaves the letters,
// curls away on small eddies, thins out and is gone before it gets far.
const MIX = `${HEADER}
uniform sampler2D uVelocity;
uniform sampler2D uMix;
uniform vec2 uSize;
uniform float uScale;
uniform float uTime;
uniform float uDt;
uniform float uFollow;
uniform float uSpread;
uniform sampler2D uLayer;
uniform vec2 uBend;
uniform float uKeep;
uniform float uSource;

// a divergence-free swirl: the curl of a few drifting waves
vec2 eddy(vec2 p, vec2 k, float phase, float speed) {
  return vec2(k.y, -k.x) / length(k) * cos(dot(p, k) + phase + uTime * speed);
}

void main() {
  vec2 p = (vUv - 0.5) * uSize / uScale * 0.0105;
  p += 0.8 * vec2(sin(p.y * 1.9 + uTime * 0.23), sin(p.x * 1.3 - uTime * 0.19));
  float marble = 0.5 + 0.5 * sin(p.x * 1.15 + p.y * 1.4 + uTime * 0.3 + 1.2 * sin(p.y * 1.1 - uTime * 0.14));

  vec2 flow = texture(uVelocity, vUv).xy;
  vec2 q = vUv * uSize / uScale;
  vec2 own =
    eddy(q, vec2(0.021, 0.006), 0.0, 0.7) * 13.0 +
    eddy(q, vec2(-0.009, 0.026), 2.1, -0.55) * 12.0 +
    eddy(q, vec2(0.041, -0.030), 4.3, 0.9) * 10.0 +
    eddy(q, vec2(0.052, 0.047), 1.2, -1.1) * 8.0;
  vec2 drift = own * uScale + flow * 0.2 / (1.0 + length(flow) / 200.0);
  vec2 from = vUv - drift * uDt / uSize;
  vec2 d = sqrt(2.0 * uSpread * uDt) / uSize;
  vec2 carried = 0.25 * (
    texture(uMix, from + d).xy + texture(uMix, from - d).xy +
    texture(uMix, from + vec2(d.x, -d.y)).xy + texture(uMix, from + vec2(-d.x, d.y)).xy);

  vec2 at = vUv - flow / (1.0 + length(flow) / 700.0) * uBend;
  vec2 c = 0.25 / vec2(textureSize(uMix, 0));
  float fresh = 0.25 * (
    texture(uLayer, at + c).r + texture(uLayer, at - c).r +
    texture(uLayer, at + vec2(c.x, -c.y)).r + texture(uLayer, at + vec2(-c.x, c.y)).r);
  fragColor = vec4(mix(carried.x, marble, uFollow), max(carried.y * uKeep, fresh * uSource), 0.0, 1.0);
}`;

const DISPLAY = `${HEADER}
uniform sampler2D uVelocity;
uniform sampler2D uPalette;
uniform vec2 uSimSize;
uniform float uSpeedScale;
uniform float uLight;
uniform vec4 uBackground;
uniform sampler2D uLayer;
uniform float uHasLayer;
uniform sampler2D uMix;
uniform float uSettle;
uniform vec4 uReach; // the drawn part of the canvas: left, bottom, right, top
uniform float uFade;
uniform vec2 uBend;

vec2 velocityAt(vec2 uv) {
  vec2 st = uv * uSimSize - 0.5;
  vec2 i = floor(st);
  vec2 f = st - i;
  vec2 f2 = f * f;
  vec2 f3 = f2 * f;
  vec2 w0 = (-f3 + 3.0 * f2 - 3.0 * f + 1.0) / 6.0;
  vec2 w1 = (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0;
  vec2 w2 = (-3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 h0 = (i - 0.5 + w1 / g0) / uSimSize;
  vec2 h1 = (i + 1.5 + w3 / g1) / uSimSize;
  vec2 a = texture(uVelocity, vec2(h0.x, h0.y)).xy;
  vec2 b = texture(uVelocity, vec2(h1.x, h0.y)).xy;
  vec2 c = texture(uVelocity, vec2(h0.x, h1.y)).xy;
  vec2 d = texture(uVelocity, vec2(h1.x, h1.y)).xy;
  return g0.y * (g0.x * a + g1.x * b) + g1.y * (g0.x * c + g1.x * d);
}

void main() {
  vec2 flow = velocityAt(vUv);
  if (uHasLayer > 0.5) {
    // the liquid stays unseen: only the layer, in its mixing colours
    vec2 at = vUv - flow / (1.0 + length(flow) / 700.0) * uBend;
    float cover = texture(uLayer, at).r;
    vec2 mixed = texture(uMix, vUv).xy;
    float place = mixed.x * (1.0 - uSettle);
    vec2 inside = min(gl_FragCoord.xy - uReach.xy, uReach.zw - gl_FragCoord.xy);
    float halo = (1.0 - exp(-1.3 * mixed.y)) * (1.0 - uSettle) * smoothstep(0.0, uFade, min(inside.x, inside.y));
    cover += halo * (1.0 - cover);
    vec3 tone = pow(texture(uPalette, vec2(place, 0.5)).rgb, vec3(1.0 / 2.2)); // the palette is linear
    // a little noise, so the halo thins out without steps
    float dust = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
    fragColor = vec4(clamp(tone * cover + dust / 255.0 * step(0.002, cover), 0.0, cover), cover);
    return;
  }
  float speed = length(flow) * uSpeedScale;
  float level = speed < 0.75 ? speed : 0.75 + 0.25 * tanh((speed - 0.75) * 4.0);
  vec3 ink = texture(uPalette, vec2(level, 0.5)).rgb;
  float alpha = level;
  if (uLight > 0.5) {
    float hollow = smoothstep(0.7, 1.6, speed);
    alpha = smoothstep(0.08, 0.5, level) * mix(0.85, 0.1, hollow);
  } else {
    float hot = 1.0 - exp(-max(speed - 0.75, 0.0) * 1.2);
    ink = mix(ink, min(ink * 1.8 + 0.06, vec3(1.0)), hot);
  }
  vec3 color = ink * alpha + uBackground.rgb * uBackground.a * (1.0 - alpha);
  float coverage = alpha + uBackground.a * (1.0 - alpha);
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  color += (grain - 0.5) / 255.0 * step(0.002, coverage);
  fragColor = vec4(clamp(color, vec3(0.0), vec3(coverage)), coverage);
}`;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const keepFor = (persistence, dt) => Math.pow(0.5, dt / (0.35 + persistence * persistence * 12));

const parseColor = value => {
  const text = String(value || '').trim();
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const full = hex[1].length === 3 ? hex[1].replace(/./g, digit => digit + digit) : hex[1];
    return [0, 2, 4].map(index => parseInt(full.slice(index, index + 2), 16) / 255);
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text);
  if (rgb) return [rgb[1], rgb[2], rgb[3]].map(channel => clamp(parseFloat(channel) / 255, 0, 1));
  return null;
};

const toLinear = channel => (channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4));

const buildPalette = colors => {
  const stops = [];
  colors.forEach(color => {
    const parsed = parseColor(color);
    if (parsed) stops.push(parsed);
  });
  if (!stops.length) stops.push([1, 1, 1]);
  const values = stops.map(color => color.map(toLinear));
  const data = new Uint8Array(PALETTE_SIZE * 4);
  for (let index = 0; index < PALETTE_SIZE; index++) {
    const t = clamp((index / (PALETTE_SIZE - 1)) * values.length - 0.5, 0, values.length - 1);
    const from = Math.min(Math.floor(t), Math.max(values.length - 2, 0));
    const to = Math.min(from + 1, values.length - 1);
    const k = t - from;
    const eased = k * k * (3 - 2 * k);
    for (let channel = 0; channel < 3; channel++) {
      const value = values[from][channel] + (values[to][channel] - values[from][channel]) * eased;
      data[index * 4 + channel] = Math.round(clamp(value, 0, 1) * 255);
    }
    data[index * 4 + 3] = 255;
  }
  return data;
};

const compile = (gl, type, source) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
};

const link = (gl, fragmentSource, vertexSource = VERTEX) => {
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = vertex && fragment ? gl.createProgram() : null;
  if (!vertex || !fragment || !program) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let index = 0; index < count; index++) {
    const info = gl.getActiveUniform(program, index);
    if (info) uniforms[info.name] = gl.getUniformLocation(program, info.name);
  }
  return { program, uniforms };
};

const LiquidEther = ({
  colors = ['#5227FF', '#FF9FFC', '#B497CF'],
  intensity = 1,
  mouseForce = 20,
  cursorSize = 100,
  persistence = 0.75,
  viscosity = 0,
  resolution = 0.5,
  bounceEdges = false,
  clickBurst = true,
  autoDemo = true,
  autoSpeed = 0.5,
  autoIntensity = 2.2,
  autoResumeDelay = 1000,
  intro = true,
  lightMode = false,
  backgroundColor = 'transparent',
  maxDevicePixelRatio = 2,
  layer = null,
  onUnsupported,
  className = '',
  style
}) => {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const wakeRef = useRef(null);
  const [generation, setGeneration] = useState(0);
  const palette = Array.isArray(colors) ? colors : [colors];
  const background = backgroundColor === 'transparent' ? null : parseColor(backgroundColor);

  const settings = {
    colors: palette,
    paletteKey: palette.join(','),
    intensity: Math.max(0, intensity),
    force: Math.max(0, mouseForce),
    radius: clamp(cursorSize, 4, 600),
    persistence: clamp(persistence, 0, 1),
    viscosity: clamp(viscosity, 0, 1),
    resolution: clamp(resolution, 0.05, 1),
    walls: bounceEdges,
    clickBurst,
    autoDemo,
    autoSpeed: Math.max(0, autoSpeed),
    autoIntensity: Math.max(0, autoIntensity),
    autoResumeDelay: Math.max(0, autoResumeDelay),
    intro,
    light: lightMode,
    background: background ? [...background, 1] : [0, 0, 0, 0],
    maxRatio: clamp(maxDevicePixelRatio, 0.5, 3)
  };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const unsupportedRef = useRef(onUnsupported);
  unsupportedRef.current = onUnsupported;

  useEffect(() => {
    wakeRef.current?.();
  });

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance'
    });
    const unsupported = () => {
      if (!gl?.isContextLost()) unsupportedRef.current?.();
    };
    if (!gl) return unsupported();
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) {
      return unsupported();
    }

    const programs = {
      splat: link(gl, SPLAT),
      smooth: link(gl, SMOOTH),
      divergence: link(gl, DIVERGENCE),
      pressure: link(gl, PRESSURE),
      project: link(gl, PROJECT),
      advect: link(gl, ADVECT),
      mix: link(gl, MIX),
      sprite: link(gl, SPRITE, SPRITE_VERTEX),
      display: link(gl, DISPLAY)
    };
    if (Object.values(programs).some(entry => !entry)) return unsupported();

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const vao = gl.createVertexArray();
    const size = { width: 1, height: 1 };
    const grid = { width: 0, height: 0 };
    const mixGrid = { width: 1, height: 1 };
    let mixTime = 0;
    let mixed = false;
    const targets = {};
    const pointer = {
      x: 0,
      y: 0,
      fromX: 0,
      fromY: 0,
      dx: 0,
      dy: 0,
      inside: false,
      ready: false,
      moved: false,
      last: 0
    };
    const auto = { phase: Math.random() * 100, x: 0, y: 0, ready: false, ramp: 0 };
    const opening = { active: settingsRef.current.intro && !reduced && generation === 0, time: 0 };
    const splats = [];
    const puffs = [];
    let energy = 1;
    let lastInput = -Infinity;
    let raf = 0;
    let last = 0;
    let visible = true;
    let pageVisible = document.visibilityState !== 'hidden';
    let lost = false;
    let paletteKey = '';

    const paletteTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, paletteTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // the layer's pieces are uploaded once and put together on the card
    let sprites = [];
    let spritesVersion = -1;
    const dropSprites = () => {
      sprites.forEach(texture => gl.deleteTexture(texture));
      sprites = [];
    };
    const drawLayer = () => {
      gl.activeTexture(gl.TEXTURE0);
      if (spritesVersion !== layer.version) {
        spritesVersion = layer.version;
        dropSprites();
        sprites = layer.sprites.map(sprite => {
          const texture = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sprite.canvas);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          return texture;
        });
      }
      const { uniforms, program } = programs.sprite;
      gl.useProgram(program);
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.layer.framebuffer);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(uniforms.uAlpha, layer.alpha);
      layer.sprites.forEach((sprite, i) => {
        bindTexture(0, sprites[i], uniforms.uSprite);
        gl.uniform4f(
          uniforms.uRect,
          sprite.x / size.width,
          sprite.y / size.height,
          sprite.w / size.width,
          sprite.h / size.height
        );
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      });
      gl.disable(gl.BLEND);
    };

    // Where frames keep coming late, draw fewer pixels.
    let quality = 1;
    let pace60 = 16;
    let paced = 0;
    const watchPace = ms => {
      if (ms <= 0 || ms > 250) return;
      pace60 += (ms - pace60) * 0.06;
      paced += 1;
      if (paced < 45 || pace60 < 23 || quality < 0.7) return;
      quality *= 0.8;
      paced = 0;
      pace60 = 16;
      resize();
    };

    const updatePalette = s => {
      if (s.paletteKey === paletteKey) return;
      paletteKey = s.paletteKey;
      gl.bindTexture(gl.TEXTURE_2D, paletteTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PALETTE_SIZE, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, buildPalette(s.colors));
    };

    const makeTarget = (width, height, channels) => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        channels === 2 ? gl.RG16F : channels === 1 ? gl.R16F : gl.R8,
        width,
        height,
        0,
        channels === 2 ? gl.RG : gl.RED,
        channels ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
        null
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { texture, framebuffer };
    };

    const dropTargets = (keys = Object.keys(targets)) => {
      keys.forEach(key => {
        if (!targets[key]) return;
        gl.deleteTexture(targets[key].texture);
        gl.deleteFramebuffer(targets[key].framebuffer);
        delete targets[key];
      });
    };

    const resize = () => {
      const s = settingsRef.current;
      const rect = container.getBoundingClientRect();
      const cssWidth = Math.max(1, rect.width);
      const cssHeight = Math.max(1, rect.height);
      const density = window.devicePixelRatio || 1;
      const budget = layer ? LAYER_PIXEL_BUDGET : PIXEL_BUDGET;
      const best = Math.min(density, s.maxRatio, Math.sqrt(budget / (cssWidth * cssHeight)));
      // thin letters blur below one pixel to a pixel
      const ratio = layer ? Math.max(Math.min(best, 1), best * quality) : best * quality;
      const width = Math.max(1, Math.round(cssWidth * ratio));
      const height = Math.max(1, Math.round(cssHeight * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        dropTargets(['layer']);
      }
      if (layer && !targets.layer) targets.layer = makeTarget(width, height, 0);
      size.width = cssWidth;
      size.height = cssHeight;
      const base = s.resolution * 0.5;
      const scale = base * Math.min(1, Math.sqrt(MAX_CELLS / (cssWidth * cssHeight * base * base)));
      const gridWidth = clamp(Math.round(cssWidth * scale), 16, 1024);
      const gridHeight = clamp(Math.round(cssHeight * scale), 16, 1024);
      if (gridWidth === grid.width && gridHeight === grid.height) return;
      dropTargets(Object.keys(targets).filter(key => key !== 'layer'));
      grid.width = gridWidth;
      grid.height = gridHeight;
      targets.velocity = makeTarget(gridWidth, gridHeight, 2);
      targets.velocityNext = makeTarget(gridWidth, gridHeight, 2);
      targets.divergence = makeTarget(gridWidth, gridHeight, 1);
      targets.pressure = makeTarget(gridWidth, gridHeight, 1);
      targets.pressureNext = makeTarget(gridWidth, gridHeight, 1);
      if (layer) {
        const fine = Math.min(1, Math.sqrt(MAX_MIX_CELLS / (cssWidth * cssHeight)));
        mixGrid.width = Math.max(1, Math.round(cssWidth * fine));
        mixGrid.height = Math.max(1, Math.round(cssHeight * fine));
        targets.mix = makeTarget(mixGrid.width, mixGrid.height, 2);
        targets.mixNext = makeTarget(mixGrid.width, mixGrid.height, 2);
        mixed = false;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };

    const swap = (a, b) => {
      const held = targets[a];
      targets[a] = targets[b];
      targets[b] = held;
    };

    const bindTexture = (unit, texture, location) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(location, unit);
    };

    const run = (entry, output, bind) => {
      gl.useProgram(entry.program);
      gl.uniform2f(entry.uniforms.uTexel, 1 / grid.width, 1 / grid.height);
      bind(entry.uniforms);
      gl.bindFramebuffer(gl.FRAMEBUFFER, output ? output.framebuffer : null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const simulate = (s, dt) => {
      gl.viewport(0, 0, grid.width, grid.height);
      const walls = s.walls ? 1 : 0;
      splats.forEach(splat => {
        run(programs.splat, targets.velocityNext, u => {
          bindTexture(0, targets.velocity.texture, u.uVelocity);
          gl.uniform2f(u.uSize, size.width, size.height);
          gl.uniform4f(u.uSegment, splat.ax, splat.ay, splat.bx, splat.by);
          gl.uniform2f(u.uForce, splat.vx, splat.vy);
          gl.uniform1f(u.uRadius, splat.radius);
        });
        swap('velocity', 'velocityNext');
      });
      splats.length = 0;
      const passes = Math.ceil(s.viscosity * 4);
      for (let pass = 0; pass < passes; pass++) {
        run(programs.smooth, targets.velocityNext, u => {
          bindTexture(0, targets.velocity.texture, u.uVelocity);
          gl.uniform1f(u.uAmount, Math.min(1, s.viscosity * 4 - pass) * 0.9);
        });
        swap('velocity', 'velocityNext');
      }
      run(programs.divergence, targets.divergence, u => {
        bindTexture(0, targets.velocity.texture, u.uVelocity);
        gl.uniform1f(u.uWalls, walls);
      });
      for (let iteration = 0; iteration < PRESSURE_STEPS; iteration++) {
        run(programs.pressure, targets.pressureNext, u => {
          bindTexture(0, targets.pressure.texture, u.uPressure);
          bindTexture(1, targets.divergence.texture, u.uDivergence);
          gl.uniform1f(u.uWalls, walls);
        });
        swap('pressure', 'pressureNext');
      }
      run(programs.project, targets.velocityNext, u => {
        bindTexture(0, targets.pressure.texture, u.uPressure);
        bindTexture(1, targets.velocity.texture, u.uVelocity);
        gl.uniform1f(u.uWalls, walls);
      });
      swap('velocity', 'velocityNext');
      run(programs.advect, targets.velocityNext, u => {
        bindTexture(0, targets.velocity.texture, u.uVelocity);
        gl.uniform2f(u.uStep, dt / size.width, dt / size.height);
        gl.uniform1f(u.uKeep, keepFor(s.persistence, dt));
        gl.uniform1f(u.uWalls, walls);
      });
      swap('velocity', 'velocityNext');
    };

    const layerBend = u => {
      const bend = 0.04 * (layer?.bend ?? 0);
      gl.uniform2f(u.uBend, bend / size.width, bend / size.height);
    };

    // Only the part of the canvas the layer and its colour can reach is worked on.
    // Returns that part in the pixels of a target `width` x `height` big.
    const clipToLayer = (width, height) => {
      const reach = Math.max(40, LAYER_REACH * layer.scale);
      const k = width / size.width;
      const edge = pick => layer.sprites.map(pick);
      const left = Math.floor((Math.min(...edge(a => a.x)) - reach) * k);
      const right = Math.ceil((Math.max(...edge(a => a.x + a.w)) + reach) * k);
      const bottom = Math.floor(height - (Math.max(...edge(a => a.y + a.h)) + reach) * k);
      const top = Math.ceil(height - (Math.min(...edge(a => a.y)) - reach) * k);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(left, bottom, Math.max(0, right - left), Math.max(0, top - bottom));
      return { reach: [left, bottom, right, top], fade: reach * 0.7 * k };
    };

    const mixColors = dt => {
      if (!layer.still) mixTime += dt;
      gl.viewport(0, 0, mixGrid.width, mixGrid.height);
      if (mixed) clipToLayer(mixGrid.width, mixGrid.height);
      run(programs.mix, targets.mixNext, u => {
        bindTexture(0, targets.velocity.texture, u.uVelocity);
        bindTexture(1, targets.mix.texture, u.uMix);
        bindTexture(2, targets.layer.texture, u.uLayer);
        layerBend(u);
        gl.uniform1f(u.uKeep, Math.pow(0.5, dt / HALO_HALF_LIFE));
        gl.uniform1f(u.uSource, layer.halo);
        gl.uniform2f(u.uSize, size.width, size.height);
        gl.uniform1f(u.uScale, layer.scale);
        gl.uniform1f(u.uTime, mixTime + layer.phase * 6);
        gl.uniform1f(u.uDt, dt);
        gl.uniform1f(u.uFollow, mixed ? 1 - Math.exp(-dt / MIX_FOLLOW) : 1);
        gl.uniform1f(u.uSpread, MIX_SPREAD * layer.scale * layer.scale);
      });
      gl.disable(gl.SCISSOR_TEST);
      mixed = true;
      swap('mix', 'mixNext');
    };

    const render = s => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      let clip = null;
      if (layer) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        clip = clipToLayer(canvas.width, canvas.height);
      }
      run(programs.display, null, u => {
        bindTexture(0, targets.velocity.texture, u.uVelocity);
        bindTexture(1, paletteTexture, u.uPalette);
        gl.uniform1f(u.uHasLayer, layer ? 1 : 0);
        layerBend(u);
        if (layer) {
          bindTexture(2, targets.layer.texture, u.uLayer);
          bindTexture(3, targets.mix.texture, u.uMix);
          gl.uniform1f(u.uSettle, layer.settle);
          gl.uniform4fv(u.uReach, clip.reach);
          gl.uniform1f(u.uFade, clip.fade);
        }
        gl.uniform2f(u.uSimSize, grid.width, grid.height);
        gl.uniform1f(u.uSpeedScale, (1.25 * s.intensity) / (0.84 * Math.max(size.width, size.height)));
        gl.uniform1f(u.uLight, s.light ? 1 : 0);
        gl.uniform4f(u.uBackground, s.background[0], s.background[1], s.background[2], s.background[3]);
      });
      gl.disable(gl.SCISSOR_TEST);
    };

    const wander = t => {
      const x = 0.62 * Math.sin(t * 0.83 + 1.3) + 0.38 * Math.sin(t * 1.71 + 0.4);
      const y = 0.6 * Math.sin(t * 1.07 + 2.1) + 0.4 * Math.cos(t * 0.61 + 0.7);
      return [(0.5 + 0.41 * x) * size.width, (0.5 + 0.41 * y) * size.height];
    };

    const sweep = t => {
      const k = clamp(t / 1.4, 0, 1);
      const eased = 1 - Math.pow(1 - k, 3);
      const angle = -0.6 + eased * 3.6;
      const reach = 0.08 + 0.3 * eased;
      return [
        (0.5 + Math.cos(angle) * reach * 1.1) * size.width,
        (0.5 + Math.sin(angle) * reach * (size.width / size.height) * 0.75) * size.height
      ];
    };

    const addStroke = (from, to, dt, scale, radius) => {
      splats.push({
        ax: from[0],
        ay: from[1],
        bx: to[0],
        by: to[1],
        vx: clamp(((to[0] - from[0]) / dt) * scale, -6000, 6000),
        vy: clamp(((to[1] - from[1]) / dt) * scale, -6000, 6000),
        radius
      });
    };

    const frame = now => {
      raf = 0;
      if (lost) return;
      const s = settingsRef.current;
      const dt = clamp((now - last) / 1000 || 0, 0, 1 / 30);
      if (layer) {
        // real time, so a slow machine drops frames rather than slowing down
        layer.draw(clamp((now - last) / 1000 || 0, 0, 0.1));
        watchPace(now - last);
      }
      updatePalette(layer ? { colors: layer.colors, paletteKey: layer.colors.join() } : s);
      last = Math.max(last, now);
      const pace = Math.min(1, dt * 60);
      const idle = now - lastInput > s.autoResumeDelay && !pointer.inside;

      if (opening.active && dt > 0) {
        const from = sweep(opening.time);
        opening.time += dt;
        const fade = Math.sin(Math.min(1, opening.time / 1.4) * Math.PI);
        addStroke(from, sweep(opening.time), dt, 0.2 * fade, s.radius);
        energy = 1;
        if (opening.time > 1.4) opening.active = false;
      } else if (s.autoDemo && !reduced && idle && dt > 0) {
        auto.ramp = Math.min(1, auto.ramp + dt / 0.8);
        auto.phase += dt * s.autoSpeed * 1.6;
        const spot = wander(auto.phase);
        if (auto.ready) {
          const gust = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(auto.phase * 2.6), 2);
          const scale = (s.force / 20) * 0.45 * s.autoIntensity * auto.ramp * auto.ramp * gust * pace;
          addStroke([auto.x, auto.y], spot, dt, scale, s.radius);
        }
        auto.x = spot[0];
        auto.y = spot[1];
        auto.ready = true;
        energy = 1;
      } else {
        auto.ramp = 0;
      }

      if (layer && dt > 0) {
        layer.takeStrokes().forEach(stroke => addStroke(stroke.from, stroke.to, dt, 0.16 * pace, stroke.radius));
      }

      if (pointer.moved && dt > 0) {
        pointer.moved = false;
        const span = Math.max(now - pointer.last, 8) / 1000;
        addStroke([pointer.fromX, pointer.fromY], [pointer.x, pointer.y], span, (s.force / 20) * 0.15 * pace, s.radius);
        pointer.fromX = pointer.x;
        pointer.fromY = pointer.y;
        pointer.last = now;
        energy = 1;
      }

      const puff = puffs.shift();
      if (puff) splats.push(puff);

      gl.bindVertexArray(vao);
      if (layer) drawLayer();
      gl.disable(gl.BLEND);
      if (dt > 0) simulate(s, dt);
      if (dt > 0 && layer) mixColors(dt);
      render(s);

      energy *= keepFor(s.persistence, dt);
      const busy = !!layer || opening.active || (s.autoDemo && !reduced) || energy > 0.002 || puffs.length > 0 || pointer.moved;
      if (busy && visible && pageVisible) raf = requestAnimationFrame(frame);
    };

    const wake = () => {
      if (raf || lost || !visible || !pageVisible) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    wakeRef.current = () => {
      resize();
      render(settingsRef.current);
      wake();
    };

    const locate = event => {
      const rect = container.getBoundingClientRect();
      return {
        x: event.clientX - rect.left,
        y: rect.bottom - event.clientY,
        inside:
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom
      };
    };

    const onPointerMove = event => {
      const spot = locate(event);
      pointer.inside = spot.inside;
      if (!spot.inside) {
        pointer.ready = false;
        return;
      }
      lastInput = performance.now();
      opening.active = false;
      if (!pointer.ready) {
        pointer.fromX = spot.x;
        pointer.fromY = spot.y;
        pointer.x = spot.x;
        pointer.y = spot.y;
        pointer.last = lastInput;
        pointer.ready = true;
      }
      const travelX = spot.x - pointer.x;
      const travelY = spot.y - pointer.y;
      if (Math.hypot(travelX, travelY) > 0.5) {
        pointer.dx = pointer.dx * 0.7 + travelX * 0.3;
        pointer.dy = pointer.dy * 0.7 + travelY * 0.3;
      }
      pointer.x = spot.x;
      pointer.y = spot.y;
      pointer.moved = true;
      wake();
    };

    const onPointerDown = event => {
      const s = settingsRef.current;
      const spot = locate(event);
      if (!spot.inside) return;
      lastInput = performance.now();
      if (!s.clickBurst || reduced) return;
      const angle =
        Math.hypot(pointer.dx, pointer.dy) > 1 ? Math.atan2(pointer.dy, pointer.dx) : Math.random() * Math.PI * 2;
      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);
      const reach = s.radius * 0.5;
      const push = 1400 * (s.force / 20);
      puffs.push({
        ax: spot.x - dirX * reach,
        ay: spot.y - dirY * reach,
        bx: spot.x + dirX * reach,
        by: spot.y + dirY * reach,
        vx: dirX * push,
        vy: dirY * push,
        radius: s.radius * 0.9
      });
      if (puffs.length > 4) puffs.shift();
      energy = 1;
      wake();
    };

    const onLeave = () => {
      pointer.inside = false;
      pointer.ready = false;
    };

    const onPointerUp = event => {
      if (event.pointerType !== 'mouse') onLeave();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);

    const onLost = event => {
      event.preventDefault();
      lost = true;
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const onRestored = () => setGeneration(value => value + 1);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);

    const resizeObserver = new ResizeObserver(() => {
      resize();
      render(settingsRef.current);
      wake();
    });
    resizeObserver.observe(container);

    const intersection = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      wake();
    });
    intersection.observe(container);

    const onVisibility = () => {
      pageVisible = document.visibilityState !== 'hidden';
      wake();
    };
    document.addEventListener('visibilitychange', onVisibility);

    resize();
    wake();

    return () => {
      cancelAnimationFrame(raf);
      wakeRef.current = null;
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      if (!gl.isContextLost()) {
        dropTargets();
        gl.deleteTexture(paletteTexture);
        dropSprites();
        gl.deleteVertexArray(vao);
        Object.values(programs).forEach(entry => gl.deleteProgram(entry.program));
      }
      // a moment later, in case this is only a re-run on the same canvas
      setTimeout(() => {
        if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext();
      });
    };
  }, [generation, layer]);

  return (
    <div ref={containerRef} className={`liquid-ether${className ? ` ${className}` : ''}`} style={style}>
      <canvas ref={canvasRef} className="liquid-ether__canvas" aria-hidden="true" />
    </div>
  );
};

export default LiquidEther;
