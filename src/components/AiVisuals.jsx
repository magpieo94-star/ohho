import { useEffect, useState } from 'react';
import { AI_VISUALS, RIGHTS_NOTICE } from '../data/site';
import { loadInstagram } from '../instagram';
import { ACCENTS } from '../accent';

export const AI_ACCENT = ACCENTS[1];

export default function AiVisuals({ active }) {
  const [items, setItems] = useState(null);

  // the grid's pictures load the first time the page is opened, not with
  // the home page behind it
  useEffect(() => {
    if (!active || items) return undefined;
    let alive = true;
    loadInstagram().then(list => alive && setItems(list));
    return () => {
      alive = false;
    };
  }, [active, items]);

  return (
    <article className="case ai" style={{ '--accent': AI_ACCENT }}>
      <header className="case-hero">
        <p className="case-kicker">
          <span className="case-dot" aria-hidden="true" />
          <span className="ai-handle">{AI_VISUALS.links[0].text}</span>
        </p>
        <h1 className="case-title">{AI_VISUALS.title}</h1>
        <p className="case-kind">{AI_VISUALS.kind}</p>
      </header>

      <ul className="ai-links">
        {AI_VISUALS.links.map(l => (
          <li key={l.label}>
            <a href={l.href} target="_blank" rel="noopener">
              {l.label}
              <span aria-hidden="true" className="contact-arrow">
                ↗
              </span>
            </a>
          </li>
        ))}
      </ul>

      {items && items.length > 0 && (
        <ul className="ai-grid">
          {items.map(item => (
            <li key={item.id}>
              <a href={item.permalink} target="_blank" rel="noopener" aria-label="Open on Instagram">
                <img src={item.image} alt={item.caption ? item.caption.slice(0, 120) : 'AI visual'} loading="lazy" decoding="async" />
              </a>
            </li>
          ))}
        </ul>
      )}

      {items && items.length === 0 && (
        <p className="ai-empty">
          The latest posts appear here from Instagram.{' '}
          <a href={AI_VISUALS.links[0].href} target="_blank" rel="noopener">
            See them on {AI_VISUALS.links[0].text} ↗
          </a>
        </p>
      )}

      <p className="legal">{RIGHTS_NOTICE}</p>
    </article>
  );
}
