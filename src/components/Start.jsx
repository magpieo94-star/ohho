import { useEffect, useMemo, useRef, useState } from 'react';
import LiquidEther from './LiquidEther';
import createNameInk from '../nameInk';

const DOUBLE_TAP_MS = 420;
const TAP_SLOP_PX = 10;

// The start page: only the name, adrift in liquid. A double click (or double
// tap, or Enter) on it opens the portfolio, and the name flies up to become
// the wordmark in the portfolio's header.
export default function Start({ hue, leaving, onEnter }) {
  const rootRef = useRef(null);
  const nameRef = useRef(null);
  const press = useRef(null);
  const lastTap = useRef(null);
  const [plain, setPlain] = useState(false); // no WebGL2: the name alone

  const ink = useMemo(
    () =>
      createNameInk({
        hue,
        reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        onColor: color => rootRef.current?.style.setProperty('--start-ink', color)
      }),
    [hue]
  );

  useEffect(() => {
    let alive = true;
    const place = () => {
      const root = rootRef.current;
      ink.resize(root.clientWidth, root.clientHeight);
      const { left, top, boxW, boxH } = ink.box;
      Object.assign(nameRef.current.style, {
        left: `${left - 60}px`,
        top: `${top - 45}px`,
        width: `${boxW + 120}px`,
        height: `${boxH + 110}px`
      });
    };
    place();
    document.fonts?.load('100 100px Inter').then(() => {
      if (!alive) return;
      ink.refont();
      place();
    });
    window.addEventListener('resize', place);
    return () => {
      alive = false;
      window.removeEventListener('resize', place);
    };
  }, [ink]);

  useEffect(() => {
    if (leaving) ink.enterTo(document.querySelector('.home .brand')?.getBoundingClientRect());
  }, [leaving, ink]);

  // without the liquid, the name's own canvas goes on the page and runs itself
  useEffect(() => {
    if (!plain) return undefined;
    const root = rootRef.current;
    ink.canvas.className = 'start-plain';
    root.prepend(ink.canvas);
    let last = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      ink.draw(Math.min(0.05, Math.max(0, now - last) / 1000));
      ink.paint();
      last = now;
      raf = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(raf);
      ink.canvas.remove();
    };
  }, [plain, ink]);

  const onPointerUp = e => {
    const from = press.current;
    press.current = null;
    if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) > TAP_SLOP_PX) {
      lastTap.current = null;
      return;
    }
    const prev = lastTap.current;
    if (prev && e.timeStamp - prev.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 40) {
      lastTap.current = null;
      onEnter();
      return;
    }
    lastTap.current = { t: e.timeStamp, x: e.clientX, y: e.clientY };
  };

  return (
    <section
      ref={rootRef}
      className={`start${leaving ? ' is-leaving' : ''}`}
      aria-label="Start"
      inert={leaving ? '' : undefined}
    >
      {!plain && (
        <LiquidEther
          className="start-liquid"
          layer={ink}
          onUnsupported={() => setPlain(true)}
          intensity={0.6}
          mouseForce={20}
          cursorSize={110}
          persistence={0.62}
          resolution={0.5}
          autoIntensity={1.5}
          autoSpeed={0.4}
          maxDevicePixelRatio={1.5}
        />
      )}
      <button
        ref={nameRef}
        type="button"
        className="start-name"
        aria-label="Oh Hojin — enter the portfolio"
        onPointerDown={e => {
          press.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={onPointerUp}
        onClick={e => {
          if (e.detail === 0) onEnter(); // keyboard and screen readers
        }}
      />
      <p className="home-hint start-hint" aria-hidden="true">
        <span className="hint-mouse">Double-click</span>
        <span className="hint-touch">Double-tap</span> the name to enter
      </p>
    </section>
  );
}
