import { useCallback, useMemo, useRef, useState } from 'react';
import FlexCarousel from './FlexCarousel';
import Header from './Header';
import { PROJECTS } from '../data/projects';
import { CAROUSEL } from '../data/site';
import { go } from '../useHashRoute';
import { accentFor } from '../accent';

const DOUBLE_TAP_MS = 360;
const TAP_SLOP_PX = 10;

export default function Home({ inert }) {
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  const press = useRef(null);
  const lastTap = useRef(null);

  // the carousel reads its items once per distinct list of sources, so this
  // array is built a single time rather than on every render
  const items = useMemo(
    () =>
      CAROUSEL.map(shot => {
        const p = PROJECTS[shot.project];
        return {
          src: shot.src,
          alt: shot.alt,
          title: p.name,
          subtitle: [p.kind, p.year].filter(Boolean).join(' · ')
        };
      }),
    []
  );

  const onChange = useCallback(index => {
    activeRef.current = index;
    setActive(index);
  }, []);

  // a double click (or double tap) on the centre card opens its project.
  // Counted by hand from pointer events rather than `dblclick`, so it works
  // the same on touch screens, and a drag never counts as a tap.
  const onPointerDown = e => {
    press.current = { x: e.clientX, y: e.clientY };
  };

  const onPointerUp = e => {
    const start = press.current;
    press.current = null;
    if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP_SLOP_PX) {
      lastTap.current = null;
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const fromCentre = Math.abs(e.clientX - (rect.left + rect.width / 2));
    if (fromCentre > rect.width * 0.22) {
      lastTap.current = null;
      return;
    }
    const now = e.timeStamp;
    const prev = lastTap.current;
    if (prev && now - prev.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 40) {
      lastTap.current = null;
      const project = PROJECTS[CAROUSEL[activeRef.current]?.project ?? 0];
      go(`work-${project.slug}`);
      return;
    }
    lastTap.current = { t: now, x: e.clientX, y: e.clientY };
  };

  const activeProject = CAROUSEL[active]?.project ?? 0;

  return (
    <div className="home" inert={inert ? '' : undefined} aria-hidden={inert || undefined}>
      <Header />

      <section
        className="stage"
        aria-label="Projects — double-click the centre image to open it"
        style={{ '--accent': accentFor(activeProject) }}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onKeyDown={e => {
          if (e.key === 'Enter' && e.shiftKey) go(`work-${PROJECTS[activeProject].slug}`);
        }}
      >
        <div style={{ width: '100%', height: '100%', position: 'relative' }}>
          <FlexCarousel
            items={items}
            preset="liquid"
            intro="rise"
            cardHeight={0.5}
            gap={12}
            squeeze={0.2}
            focusOnClick
            captions
            onChange={onChange}
          />
        </div>
      </section>

      <p className="home-hint" aria-hidden="true">
        Drag to browse &middot; <span className="hint-mouse">double-click</span>
        <span className="hint-touch">double-tap</span> to open
      </p>
    </div>
  );
}
