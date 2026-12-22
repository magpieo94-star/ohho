import { useCallback, useEffect, useRef, useState } from 'react';
import FlexCarousel from './FlexCarousel';
import Header from './Header';
import Timeline from './Timeline';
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
// how long the carousel waits for the Instagram feed: a first visit before
// falling back to the cover card, a return visit before using the posts it
// remembers from last time
const FEED_WAIT_MS = 6000;
const RETURN_WAIT_MS = 1500;

const yearMonth = d => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}`;
const postDate = post => {
  const d = post.timestamp ? new Date(post.timestamp) : null;
  return yearMonth(d && !Number.isNaN(d.getTime()) ? d : new Date());
};

// The carousel's cards: a few photographs per project, then the latest AI
// visuals from Instagram (or a single cover card when the feed is unavailable).
function buildCards(posts) {
  const projects = CAROUSEL.map(shot => {
    const p = PROJECTS[shot.project];
    return {
      src: shot.src,
      video: shot.video,
      alt: shot.alt,
      title: p.name,
      subtitle: p.kind,
      route: `work-${p.slug}`,
      accent: accentFor(shot.project),
      date: shot.date || p.date || p.year
    };
  });
  const ai = { title: AI_VISUALS.title, subtitle: AI_VISUALS.kind, route: 'ai-visuals', accent: AI_ACCENT };
  const visuals = posts.length
    ? posts.slice(0, INSTAGRAM_CARDS).map(post => ({
        ...ai,
        src: post.image,
        alt: 'AI visual from Instagram',
        date: postDate(post)
      }))
    : [{ ...ai, src: AI_VISUALS.cover, alt: 'AI Visuals', date: yearMonth(new Date()) }];
  return [...projects, ...visuals];
}

export default function Home({ inert, held }) {
  const [active, setActive] = useState(0);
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
  // settled once, from the freshest feed that arrives in time. A returning
  // visitor waits briefly for it and otherwise starts with the posts seen
  // last time; a first visit waits longer, and only falls back to the cover
  // card if the feed fails or takes too long.
  const [items, setItems] = useState(null);
  useEffect(() => {
    const remembered = rememberedInstagram();
    let settled = false;
    const settle = posts => {
      if (settled) return;
      settled = true;
      setItems(buildCards(posts.length ? posts : remembered));
    };
    const timer = setTimeout(() => settle([]), remembered.length ? RETURN_WAIT_MS : FEED_WAIT_MS);
    loadInstagram().then(settle);
    return () => {
      settled = true;
      clearTimeout(timer);
    };
  }, []);
  const cards = items || [];
  const timelineRef = useRef(null);
  const frameRef = useRef(null);
  const onFrame = useCallback(frame => {
    frameRef.current = frame;
    timelineRef.current?.draw(frame);
  }, []);

  const onChange = useCallback(index => {
    setActive(index);
  }, []);

  // A double click (or double tap) on a photograph opens its project; on the
  // black around the photographs it goes back to the start page. Counted by
  // hand from pointer events rather than `dblclick`, so it works the same on
  // touch screens, and a drag never counts as a tap. What was tapped is read as
  // the first tap lands, since that tap may already set the carousel moving.
  const cardUnder = e => {
    const box = stageRef.current?.getBoundingClientRect();
    if (!box) return -1;
    return frameRef.current?.cardAt(e.clientX - box.left, e.clientY - box.top)?.index ?? -1;
  };

  const onPointerDown = e => {
    if (e.button > 0 || e.target.closest('a, button')) {
      press.current = null;
      return;
    }
    press.current = { x: e.clientX, y: e.clientY, card: cardUnder(e) };
  };

  const onPointerUp = e => {
    const start = press.current;
    press.current = null;
    if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP_SLOP_PX) {
      lastTap.current = null;
      return;
    }
    const now = e.timeStamp;
    const prev = lastTap.current;
    if (prev && now - prev.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 40) {
      lastTap.current = null;
      go(prev.card < 0 ? '' : cards[prev.card].route);
      return;
    }
    lastTap.current = { t: now, x: e.clientX, y: e.clientY, card: start.card };
  };

  const activeCard = cards[active];

  return (
    <div
      className="home"
      inert={inert ? '' : undefined}
      aria-hidden={inert || undefined}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
    >
      <Header />

      <section
        ref={stageRef}
        className="stage"
        aria-label="Projects — double-click a photograph to open it"
        style={{ '--accent': activeCard?.accent || accentFor(0) }}
        onKeyDown={e => {
          if (e.key === 'Enter' && e.shiftKey && activeCard) go(activeCard.route);
        }}
      >
        <div style={{ width: '100%', height: '100%', position: 'relative' }}>
          {items && (
            <FlexCarousel
              items={items}
              paused={inert}
              held={held}
              preset="liquid"
              intro="rise"
              cardHeight={cardHeight}
              gap={12}
              squeeze={0.2}
              focusOnClick
              captions
              onChange={onChange}
              onFrame={onFrame}
            />
          )}
          {items && <Timeline ref={timelineRef} labels={cards.map(c => c.date)} accents={cards.map(c => c.accent)} />}
        </div>
      </section>

      <p className="home-hint" aria-hidden="true">
        <span className="hint-drag">Drag to browse &middot; </span>
        <span className="hint-mouse">double-click</span>
        <span className="hint-touch">double-tap</span> a photo to open, the black to go back
      </p>
    </div>
  );
}
