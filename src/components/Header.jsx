export default function Header() {
  return (
    <header className="top">
      <a className="brand" href="#/" aria-label="Oh Hojin — home">
        Oh Hojin
      </a>
      <p className="top-role">Spatial Design for IP &amp; Brands</p>
      <nav className="top-nav" aria-label="Primary">
        <a href="#/" aria-current="page">
          Work
        </a>
        <a href="#/about">About</a>
        <a href="#/contact">Contact</a>
      </nav>
    </header>
  );
}
