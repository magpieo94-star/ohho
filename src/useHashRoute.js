import { useEffect, useState } from 'react';

// Tiny hash router: '' (home), '#work-<slug>', '#about', '#contact', '#ai-visuals'.
// Hash routes keep the site a single static index.html on the Worker
// while still giving every case study its own shareable link and a
// working browser back button.
const parse = () => {
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (hash.startsWith('work-')) return { view: 'work', slug: hash.slice(5) };
  if (hash === 'about') return { view: 'about' };
  if (hash === 'contact') return { view: 'contact' };
  if (hash === 'ai-visuals') return { view: 'ai' };
  return { view: 'home' };
};

export const go = path => {
  const next = path ? `#${path}` : '';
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
