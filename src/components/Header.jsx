import { ABOUT_INTRO } from '../data/site';

export default function Header() {
  return (
    <header className="top">
      <div className="top-id">
        <a className="brand" href="#" aria-label="Oh Hojin — start page">
          OH HO JIN
        </a>
        <p className="top-intro">{ABOUT_INTRO.en}</p>
      </div>
      <nav className="top-nav" aria-label="Primary">
        <a href="#work" aria-current="page">
          Work
        </a>
        <a href="#about">About</a>
        <a href="#contact">Contact</a>
      </nav>
    </header>
  );
}
