import { useRef } from 'react';
import VariableProximity from './VariableProximity';
import { ABOUT_INTRO, EDUCATION, EXPERIENCE, CLIENTS, RIGHTS_NOTICE } from '../data/site';

// The intro is set like a type poster: hairline letters, numbered like an
// index. They thicken as the cursor passes over them; with no cursor near, a
// slow wave of weight drifts through the text instead.
const PROXIMITY = {
  fromFontVariationSettings: "'wght' 100",
  toFontVariationSettings: "'wght' 420",
  radius: 80,
  falloff: 'gaussian',
  smoothing: 0.3,
  idleWave: true
};

function Entries({ title, list }) {
  return (
    <div className="about-group">
      <h2 className="label">{title}</h2>
      <ul>
        {list.map(e => (
          <li key={e.org}>
            <strong>{e.org}</strong>
            <span>{e.detail}</span>
            <em>{e.date}</em>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function About() {
  const introRef = useRef(null);
  return (
    <article className="page about">
      <header className="page-hero about-hero" ref={introRef}>
        <div className="about-line">
          <span className="about-num" aria-hidden="true">①</span>
          <p className="about-lead about-lead-ko" lang="ko">
            <VariableProximity label={ABOUT_INTRO.ko} containerRef={introRef} {...PROXIMITY} />
          </p>
        </div>
        <div className="about-line">
          <span className="about-num" aria-hidden="true">②</span>
          <p className="about-lead about-lead-en" lang="en">
            <VariableProximity label={ABOUT_INTRO.en} containerRef={introRef} {...PROXIMITY} />
          </p>
        </div>
      </header>

      <div className="about-cv">
        <Entries title="Education" list={EDUCATION} />
        <Entries title="Experience" list={EXPERIENCE} />
      </div>

      <section className="about-clients" aria-labelledby="clients-title">
        <h2 className="label" id="clients-title">
          Projects
        </h2>
        <ul className="client-grid">
          {CLIENTS.map(c => (
            <li key={c.name} className="client">
              <div className="client-logo">
                <img src={c.logo} alt={c.name} style={c.logoHeight ? { maxHeight: c.logoHeight } : undefined} />
              </div>
              <ul className="client-projects">
                {c.projects.map((p, i) => (
                  <li key={i}>
                    {p.year && <b>{p.year}</b>}
                    {p.title}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>

      <p className="legal">{RIGHTS_NOTICE}</p>
    </article>
  );
}
