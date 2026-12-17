import { useCallback, useEffect, useState } from 'react';
import useHashRoute, { go } from './useHashRoute';
import { PROJECTS } from './data/projects';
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
    if (route.view === 'work' && projectIndex < 0) go('');
  }, [route.view, projectIndex]);

  const closeSheet = useCallback(() => go(''), []);
  const anySheetOpen = route.view !== 'home' && !(route.view === 'work' && projectIndex < 0);

  return (
    <>
      <Home inert={anySheetOpen} />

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
