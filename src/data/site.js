// About / Contact / rights-notice copy, carried over verbatim from v2.3.

export const RIGHTS_NOTICE =
  '© 2026 Oh Hojin. All rights reserved. ' +
  'Projects shown here were produced for the clients named; their brands, characters, and marks ' +
  'remain the property of their respective owners. Images and films on this site are published for ' +
  'portfolio review only — reproduction, redistribution, or use as training data for ' +
  'machine-learning systems is not permitted without written consent.';

export const ABOUT_INTRO = {
  ko: '공간을 통해 IP를 효과적으로 홍보하는 방법을 고민합니다. 공간 기반 마케팅과 공간 설계부터 제작, 실행까지 전반적인 업무를 담당합니다.',
  en: 'I think about how to effectively promote IP through space — overseeing the full process, from space-based marketing and spatial design to production and execution.'
};

export const EDUCATION = [
  { org: 'Konkuk University', detail: 'B.F.A. in Interior Design', date: '2020.03–2024.02' },
  { org: 'Yonsei University', detail: 'M.S. in Spatial Design', date: '2025–2027' }
];

export const EXPERIENCE = [{ org: 'FM Communications', detail: 'Spatial Design Team', date: '2024–present' }];

// logoHeight mirrors the per-logo optical sizing of the previous site
// (wordmark-style logos were drawn smaller than the square-ish marks).
export const CLIENTS = [
  {
    name: 'NC',
    logo: 'logos/nc.png',
    projects: [
      { year: '2025', title: 'Tokyo Game Show Booth Planning & Design' },
      { year: '2025', title: 'AGF Booth Planning & Design' }
    ]
  },
  {
    name: 'Riot Games',
    logo: 'logos/riot-games.png',
    projects: [
      { year: '2024', title: 'Arcane Season 2 Pop-up Store at Shinsegae Gangnam' },
      { year: '2024', title: 'Arcane Season 2 Fan Festival at Seongsu' },
      { year: '2025', title: 'TFT SET15 Pop-up at Seongsu' }
    ]
  },
  {
    name: 'Disney+',
    logo: 'logos/disney.png',
    projects: [{ year: '2026', title: 'Shop for Killers 2 Pop-up Store in Gangnam' }]
  },
  {
    name: 'Samsung',
    logo: 'logos/samsung.png',
    logoHeight: 16.5,
    projects: [
      { year: '2025', title: 'Samsung AI Forum Spatial Design' },
      { year: '2026', title: 'SFF/SAFE KR Spatial Design' }
    ]
  },
  {
    name: 'Hyundai Motor Group',
    logo: 'logos/hyundai-motor-group.png',
    projects: [
      { year: '2024', title: 'Corporate Event Spatial Design' },
      { year: '2025', title: 'Corporate Event Spatial Design' },
      { year: '2026', title: 'Corporate Event Spatial Design' }
    ]
  },
  {
    name: 'Virnect',
    logo: 'logos/virnect.png',
    logoHeight: 19.5,
    projects: [{ year: '2024', title: 'Year-round Exhibition Space Management' }]
  },
  {
    name: 'Nespresso',
    logo: 'logos/nespresso.png',
    logoHeight: 17.5,
    projects: [
      { year: '2024', title: 'Vertuo Pop-up Store at Shinsegae Gangnam' },
      { year: '2024', title: 'Vertuo Pop-up Store at Shinsegae Mokdong' },
      { year: '2024', title: 'Vertuo Pop-up Store at Lotte Department Store Jamsil' }
    ]
  },
  {
    name: 'CJ ENM',
    logo: 'logos/cj-enm.png',
    projects: [{ year: '2024', title: 'KCON Hong Kong Exhibition Booth Spatial Design' }]
  },
  {
    name: 'Garmin',
    logo: 'logos/garmin.png',
    logoHeight: 15.5,
    projects: [
      { year: '2025', title: 'Spoe X Influencer Event Spatial Design' },
      { year: '2025', title: 'DDP Influencer Event Spatial Design' }
    ]
  },
  {
    name: 'Mitutoyo',
    logo: 'logos/mitutoyo.png',
    logoHeight: 24,
    projects: [{ title: 'HQ Showroom Spatial Design' }, { title: 'HQ Total Interior Renovation' }]
  }
];

export const CONTACT = [
  { label: 'Email', text: 'magpieo7@naver.com', href: 'mailto:magpieo7@naver.com' },
  { label: 'Instagram', text: '@ooooohhojin', href: 'https://instagram.com/ooooohhojin', external: true },
  { label: 'LinkedIn', text: 'LinkedIn', href: 'https://www.linkedin.com/in/hojin-oh-978712383/', external: true }
];

// AI visuals: the Instagram account feeds the site automatically through the
// Worker (/api/instagram); Pinterest is linked.
export const AI_VISUALS = {
  title: 'AI Visuals',
  kind: 'Instagram · Pinterest',
  cover: 'images/ai-visuals/cover.png',
  links: [
    { label: 'Instagram', text: '@str__gth', href: 'https://www.instagram.com/str__gth/' },
    { label: 'Pinterest', text: 'Pinterest', href: 'https://pin.it/6eeJBvTiN' }
  ]
};

// The home carousel: a few photographs from each project, in project order.
// `project` is the index into PROJECTS that a card belongs to.
// `date` overrides the project's own date for a shot taken at a later
// leg of the same project.
const shot = (project, src, alt, date) => ({ project, src: `images/${src}`, alt, date });
// a card that shows its still first, then plays a short muted loop in place
const clip = (project, src, video, alt, date) => ({ ...shot(project, src, alt, date), video: `images/${video}` });

export const CAROUSEL = [
  shot(0, 'p0/08.jpg', 'Vertuo Double Espresso Bar counter in a department store'),
  shot(0, 'p0/09.jpg', 'Vertuo bar and back-bar shelving set around a structural column'),
  shot(1, 'p1/05.jpg', 'Arcane rocket photo zone at Shinsegae Gangnam'),
  shot(1, 'p1/12.jpg', 'Arcane Fan Fest entrance at S.Factory, Seongsu'),
  shot(1, 'p1/15.jpg', 'Crowd under green light in the Zaun floor of Fan Fest'),
  shot(2, 'p2/05.jpg', 'The Garbe facade dressed as the K.O. Coliseum'),
  shot(2, 'p2/11.jpg', 'Lucky-draw room with a giant chef mascot'),
  shot(3, 'p3/05.jpg', 'LIMIT ZERO BREAKERS booth under an overhead LED sky at Tokyo Game Show'),
  shot(3, 'p3/16.jpg', 'Erika prize wheel at the AGF village booth', '2025.12'),
  shot(3, 'p3/13.jpg', 'Stage event crowd at the AGF booth', '2025.12'),
  clip(4, 'p4/01-poster.jpg', 'p4/01-loop.mp4', 'Killers’ Shopping Mall container facade on Gangnam-daero'),
  shot(4, 'p4/05.jpg', 'Red-lit weapons shop counter inside the pop-up'),
  shot(4, 'p4/02.jpg', 'Facade in its street context among out-of-home ads')
];
