import { ABOUT_INTRO, EDUCATION, EXPERIENCE, CLIENTS, RIGHTS_NOTICE } from '../data/site';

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
  return (
    <article className="page about">
      <header className="page-hero">
        <p className="about-lead about-lead-ko" lang="ko">
          {ABOUT_INTRO.ko}
        </p>
        <p className="about-lead" lang="en">
          {ABOUT_INTRO.en}
        </p>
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
