import { useCallback, useEffect, useRef, useState } from 'react';
import FlexCarousel from './FlexCarousel';
import Header from './Header';
import { PROJECTS } from '../data/projects';
import { AI_VISUALS, CAROUSEL } from '../data/site';
import { go } from '../useHashRoute';
import { accentFor } from '../accent';
import { loadInstagram, rememberedInstagram } from '../instagram';
import { AI_ACCENT } from './AiVisuals';

const DOUBLE_TAP_MS = 360;
const TAP_SLOP_PX = 10;
// the centre card stands at 80% of a third of the screen's height
const CARD_SHARE_OF_SCREEN = (1 / 3) * 0.8;
// the newest Instagram posts that join the carousel after the projects
const INSTAGRAM_CARDS = 2;
// how long a first-time visitor's carousel waits for the Instagram feed
// before starting without it (returning visitors start at once, see below)
const FEED_WAIT_MS = 6000;

// The carousel's cards: a few photographs per project, then the latest AI
// visuals from Instagram (or a single cover card when the feed is unavailable).
function buildCards(posts) {
  const projects = CAROUSEL.map(shot => {
    const p = PROJECTS[shot.project];
    return {
      src: shot.src,
      alt: shot.alt,
      title: p.name,
      subtitle: [p.kind, p.year].filter(Boolean).join(' · '),
      route: `work-${p.slug}`,
      accent: accentFor(shot.project)
    };
  });
  const ai = { title: AI_VISUALS.title, subtitle: AI_VISUALS.kind, route: 'ai-visuals', accent: AI_ACCENT };
  const visuals = posts.length
    ? posts.slice(0, INSTAGRAM_CARDS).map(post => ({ ...ai, src: post.image, alt: 'AI visual from Instagram' }))
    : [{ ...ai, src: AI_VISUALS.cover, alt: 'AI Visuals' }];
  return [...projects, ...visuals];
}

export default function Home({ inert }) {
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  const press = useRef(null);
  const lastTap = useRef(null);
  const stageRef = useRef(null);
  const [cardHeight, setCardHeight] = useState(0.4);

  // the carousel sizes its cards as a fraction of its own box, so convert
  // "a third of the screen" into that fraction whenever either one resizes
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const measure = () => {
      const h = stage.clientHeight;
      if (!h) return;
      const share = (window.innerHeight * CARD_SHARE_OF_SCREEN) / h;
      setCardHeight(Math.round(Math.min(0.9, Math.max(0.15, share)) * 1000) / 1000);
    };
    measure();
    const stageObserver = new ResizeObserver(measure);
    stageObserver.observe(stage);
    window.addEventListener('resize', measure);
    return () => {
      stageObserver.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  // The carousel restarts whenever its list of images changes, so the list is
  // settled once. A returning visitor starts at once with the posts seen last
  // time (a newer feed shows on the next visit); a first visit waits for the
  // feed, and only falls back to the cover card if it fails or takes too long.
  const [items, setItems] = useState(() => {
    const remembered = rememberedInstagram();
    return remembered.length ? buildCards(remembered) : null;
  });
  useEffect(() => {
    if (items) return undefined;
    let settled = false;
    const settle = posts => {
      if (settled) return;
      settled = true;
      setItems(buildCards(posts));
    };
    const timer = setTimeout(() => settle([]), FEED_WAIT_MS);
    loadInstagram().then(settle);
    return () => {
      settled = true;
      clearTimeout(timer);
    };
    // runs once: `items` only matters for the first render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const cards = items || [];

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
      const card = cards[activeRef.current];
      if (card) go(card.route);
      return;
    }
    lastTap.current = { t: now, x: e.clientX, y: e.clientY };
  };

  const activeCard = cards[active];

  return (
    <div className="home" inert={inert ? '' : undefined} aria-hidden={inert || undefined}>
      <Header />

      <section
        ref={stageRef}
        className="stage"
        aria-label="Projects — double-click the centre image to open it"
        style={{ '--accent': activeCard?.accent || accentFor(0) }}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onKeyDown={e => {
          if (e.key === 'Enter' && e.shiftKey && activeCard) go(activeCard.route);
        }}
      >
        <div style={{ width: '100%', height: '100%', position: 'relative' }}>
          {items && (
            <FlexCarousel
              items={items}
              preset="liquid"
              intro="rise"
              cardHeight={cardHeight}
              gap={12}
              squeeze={0.2}
              focusOnClick
              captions
              onChange={onChange}
            />
          )}
        </div>
      </section>

      <p className="home-hint" aria-hidden="true">
        Drag to browse &middot; <span className="hint-mouse">double-click</span>
        <span className="hint-touch">double-tap</span> to open
      </p>
    </div>
  );
}
