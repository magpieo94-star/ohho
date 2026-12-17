import { useEffect, useRef } from 'react';
import { PROJECTS } from '../data/projects';
import { RIGHTS_NOTICE } from '../data/site';
import { accentFor } from '../accent';

const asset = src => src.replace(/^\//, '');

// Films play by themselves, muted and looping, while their page is open, and
// stop when it closes; the controls stay for sound and scrubbing.
function Film({ item, active }) {
  const ref = useRef(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (active && !still) video.play().catch(() => {});
    else video.pause();
  }, [active, item.src]);
  return (
    <video
      ref={ref}
      poster={asset(item.poster)}
      controls
      muted
      loop
      preload={active ? 'auto' : 'none'}
      playsInline
      style={item.ar ? { aspectRatio: item.ar } : undefined}
    >
      <source src={asset(item.src)} type="video/mp4" />
    </video>
  );
}

function Media({ item, onZoom, active }) {
  if (item.video) return <Film item={item} active={active} />;
  return (
    <button type="button" className="case-zoom" onClick={() => onZoom(asset(item.src))} aria-label="Enlarge image">
      <img src={asset(item.src)} alt="" loading="lazy" decoding="async" />
    </button>
  );
}

export default function CaseStudy({ index, onZoom, active = false }) {
  const p = PROJECTS[index];
  const next = PROJECTS[(index + 1) % PROJECTS.length];

  return (
    <article className="case" style={{ '--accent': accentFor(index) }}>
      <header className="case-hero">
        <p className="case-kicker">
          <span className="case-dot" aria-hidden="true" />
          {p.num}
          {p.client && <> — {p.client}</>}
        </p>
        <h1 className="case-title">{p.name}</h1>
        <p className="case-kind">
          {p.kind}
          {p.year && <span> · {p.year}</span>}
        </p>
      </header>

      <dl className="case-meta">
        {p.meta.map(m => (
          <div key={m.label}>
            <dt>{m.label}</dt>
            <dd>{m.value}</dd>
          </div>
        ))}
      </dl>

      <p className="case-overview">{p.overview}</p>

      <div className="case-sections">
        {p.sections.map((s, si) => (
          <section className="case-section" key={si}>
            {s.title && <h2 className="case-section-title">{s.title}</h2>}
            <div className="case-rows" style={s.imgSpacing ? { '--row-gap': `${s.imgSpacing}px` } : undefined}>
              {s.rows.map((row, ri) => (
                <div className={`case-row${row.length > 1 ? ' is-multi' : ''}`} key={ri}>
                  {row.map((item, ii) => (
                    <figure className="case-figure" key={ii} style={item.ar ? { flexGrow: item.ar } : undefined}>
                      <Media item={item} onZoom={onZoom} active={active} />
                      {item.tag && <figcaption>{item.tag}</figcaption>}
                    </figure>
                  ))}
                </div>
              ))}
            </div>
            <div className="case-caption">
              <span className="case-caption-num">{String(si + 1).padStart(2, '0')}</span>
              <p>{s.caption}</p>
            </div>
          </section>
        ))}
      </div>

      <p className="legal">{RIGHTS_NOTICE}</p>

      <a className="case-next" href={`#work-${next.slug}`} style={{ '--accent': accentFor((index + 1) % PROJECTS.length) }}>
        <span className="case-next-label">Next project — {next.num}</span>
        <span className="case-next-name">
          {next.name} <span aria-hidden="true">→</span>
        </span>
      </a>
    </article>
  );
}
