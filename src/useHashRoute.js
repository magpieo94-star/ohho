import { useEffect, useState } from 'react';

// Tiny hash router: '#/', '#/work/<slug>', '#/about', '#/contact'.
// Hash routes keep the site a single static index.html on the Worker
// while still giving every case study its own shareable link and a
// working browser back button.
const parse = () => {
  const parts = window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'work' && parts[1]) return { view: 'work', slug: parts[1] };
  if (parts[0] === 'about') return { view: 'about' };
  if (parts[0] === 'contact') return { view: 'contact' };
  return { view: 'home' };
};

export const go = path => {
  const next = `#/${path}`;
  if (window.location.hash !== next) window.location.hash = next;
};

export default function useHashRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const onHash = () => setRoute(parse());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return route;
}
