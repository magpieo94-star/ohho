import { CONTACT, RIGHTS_NOTICE } from '../data/site';

export default function Contact() {
  return (
    <article className="page contact">
      <ul className="contact-list">
        {CONTACT.map(c => (
          <li key={c.label}>
            <span className="eyebrow">{c.label}</span>
            <a href={c.href} {...(c.external ? { target: '_blank', rel: 'noopener' } : {})}>
              {c.text}
              <span aria-hidden="true" className="contact-arrow">
                ↗
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="legal">{RIGHTS_NOTICE}</p>
    </article>
  );
}
