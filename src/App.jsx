import { useCallback, useEffect, useRef, useState } from 'react';
import useHashRoute, { go } from './useHashRoute';
import { PROJECTS } from './data/projects';
import { ENTER_MS } from './nameInk';
import Start from './components/Start';
import Home from './components/Home';
import Sheet from './components/Sheet';
import CaseStudy from './components/CaseStudy';
import About from './components/About';
import Contact from './components/Contact';
import AiVisuals from './components/AiVisuals';
import Lightbox from './components/Lightbox';

export default function App() {
  const route = useHashRoute();
  const [lightbox, setLightbox] = useState(null);

  const projectIndex = route.view === 'work' ? PROJECTS.findIndex(p => p.slug === route.slug) : -1;

  // the case-study sheet keeps showing the last project while it slides
  // away, rather than going blank mid-transition
  const [shownProject, setShownProject] = useState(projectIndex >= 0 ? projectIndex : 0);
  useEffect(() => {
    if (projectIndex >= 0) setShownProject(projectIndex);
  }, [projectIndex]);

  // an unknown slug falls back to home instead of an empty sheet
  useEffect(() => {
    if (route.view === 'work' && projectIndex < 0) go('work');
  }, [route.view, projectIndex]);

  const closeSheet = useCallback(() => go('work'), []);
  const onStart = route.view === 'start';
  const anySheetOpen = !onStart && route.view !== 'home' && !(route.view === 'work' && projectIndex < 0);

  // The start page stays a moment after leaving it, while its name flies into
  // the header. Each return to it opens on another part of the colours. The portfolio
  // gets ready underneath, once the start page has settled, and is held there
  // until it is entered, so its opening motion plays then and without a wait.
  const [startShown, setStartShown] = useState(onStart);
  const [mounted, setMounted] = useState(!onStart);
  const visit = useRef(0);
  if (onStart && !startShown) {
    visit.current += 1;
    setStartShown(true);
  }
  if (!onStart && !mounted) setMounted(true);
  useEffect(() => {
    if (onStart || !startShown) return undefined;
    const timer = setTimeout(() => setStartShown(false), ENTER_MS + 150);
    return () => clearTimeout(timer);
  }, [onStart, startShown]);

  useEffect(() => {
    if (mounted) return undefined;
    const timer = setTimeout(() => setMounted(true), 1600);
    return () => clearTimeout(timer);
  }, [mounted]);

  return (
    <>
      {mounted && <Home inert={anySheetOpen || onStart} held={onStart} />}
      {startShown && <Start key={visit.current} visit={visit.current} leaving={!onStart} onEnter={closeSheet} />}

      <Sheet
        open={route.view === 'work' && projectIndex >= 0}
        onClose={closeSheet}
        label={`Work ${PROJECTS[shownProject].num} / ${String(PROJECTS.length).padStart(2, '0')}`}
        resetKey={shownProject}
        locked={!!lightbox}
      >
        <CaseStudy index={shownProject} onZoom={setLightbox} active={route.view === 'work' && projectIndex >= 0} />
      </Sheet>

      <Sheet open={route.view === 'ai'} onClose={closeSheet} label="AI Visuals" tone="white">
        <AiVisuals active={route.view === 'ai'} />
      </Sheet>

      <Sheet open={route.view === 'about'} onClose={closeSheet} label="About">
        <About active={route.view === 'about'} />
      </Sheet>

      <Sheet open={route.view === 'contact'} onClose={closeSheet} label="Contact">
        <Contact />
      </Sheet>

      <Lightbox src={lightbox} onClose={() => setLightbox(null)} />
    </>
  );
}
