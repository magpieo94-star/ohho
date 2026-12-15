import { useCallback, useMemo, useRef, useState } from 'react';
import FlexCarousel from './FlexCarousel';
import Header from './Header';
import { PROJECTS } from '../data/projects';
import { CAROUSEL, ABOUT_INTRO } from '../data/site';
import { accentFor } from '../accent';

export default function Home({ inert }) {
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);
  const justSelected = useRef(false);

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

  const activeProject = CAROUSEL[active]?.project ?? 0;
  const project = PROJECTS[activeProject];

  const onChange = useCallback(index => {
    setActive(index);
    setFocused(false);
  }, []);

  // focusOnClick zooms the clicked card; that is the moment the
  // "open case study" button steps forward. The component has no "focus
  // closed" callback, so any later tap or key on the stage hands it back.
  const onSelect = useCallback(() => {
    justSelected.current = true;
    setFocused(true);
  }, []);

  const releaseFocus = () => {
    if (justSelected.current) {
      justSelected.current = false;
      return;
    }
    setFocused(false);
  };

  return (
    <div className="home" inert={inert ? '' : undefined} aria-hidden={inert || undefined}>
      <Header />

      <p className="home-intro">{ABOUT_INTRO.en}</p>

      <section
        className="stage"
        aria-label="Selected projects"
        onPointerUp={releaseFocus}
        onKeyUp={e => {
          if (e.key === 'Escape' || e.key.startsWith('Arrow') || e.key === 'Enter' || e.key === ' ') releaseFocus();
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
            onSelect={onSelect}
          />
        </div>

        <a
          className={`stage-cta${focused ? ' is-lit' : ''}`}
          href={`#/work/${project.slug}`}
          style={{ '--accent': accentFor(activeProject) }}
        >
          <span className="stage-cta-num">{project.num}</span>
          <span className="stage-cta-label">Open case study</span>
          <span aria-hidden="true">→</span>
        </a>
      </section>

      <section className="index" aria-labelledby="index-title">
        <div className="index-head">
          <h2 id="index-title">
            Selected Work <span>({String(PROJECTS.length).padStart(2, '0')})</span>
          </h2>
          <p className="index-hint">Drag, scroll or use ← → · click a card to focus</p>
        </div>
        <ol className="index-list">
          {PROJECTS.map((p, i) => (
            <li key={p.slug} className={i === activeProject ? 'is-active' : ''} style={{ '--accent': accentFor(i) }}>
              <a href={`#/work/${p.slug}`}>
                <span className="index-num">{p.num}</span>
                <span className="index-name">{p.name}</span>
                <span className="index-kind">
                  {p.kind}
                  {p.year && <em>{p.year}</em>}
                </span>
              </a>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
