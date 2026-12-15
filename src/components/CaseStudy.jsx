import { PROJECTS } from '../data/projects';
import { RIGHTS_NOTICE } from '../data/site';
import { accentFor } from '../accent';

const asset = src => (src.startsWith('/') ? src : `/${src}`);

function Media({ item, onZoom }) {
  if (item.video) {
    return (
      <video
        poster={asset(item.poster)}
        controls
        preload="metadata"
        playsInline
        style={item.ar ? { aspectRatio: item.ar } : undefined}
      >
        <source src={asset(item.src)} type="video/mp4" />
      </video>
    );
  }
  return (
    <button type="button" className="case-zoom" onClick={() => onZoom(asset(item.src))} aria-label="Enlarge image">
      <img src={asset(item.src)} alt="" loading="lazy" decoding="async" />
    </button>
  );
}

export default function CaseStudy({ index, onZoom }) {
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
                      <Media item={item} onZoom={onZoom} />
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

      <a className="case-next" href={`#/work/${next.slug}`} style={{ '--accent': accentFor((index + 1) % PROJECTS.length) }}>
        <span className="case-next-label">Next project — {next.num}</span>
        <span className="case-next-name">
          {next.name} <span aria-hidden="true">→</span>
        </span>
      </a>
    </article>
  );
}
