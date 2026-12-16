// The Instagram feed, served by the Worker at /api/instagram (see worker/).
// The request starts as soon as this module loads, in parallel with the rest
// of the page, and is shared by the home carousel and the AI Visuals page.
// The last feed seen is kept in the browser, so a returning visitor's
// carousel can start with the posts at once. Where there is no Worker (local
// dev, the preview), it resolves to an empty list.

const STORE_KEY = 'ohho:instagram';

const normalise = items =>
  Array.isArray(items)
    ? items.filter(i => i && i.id && i.image).map(i => ({ ...i, image: i.image.replace(/^\//, '') }))
    : [];

export function rememberedInstagram() {
  try {
    return normalise(JSON.parse(localStorage.getItem(STORE_KEY) || 'null'));
  } catch {
    return [];
  }
}

async function fetchFeed() {
  try {
    const res = await fetch('./api/instagram', { headers: { accept: 'application/json' } });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return [];
    const { items } = await res.json();
    const list = normalise(items);
    if (list.length) {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(items));
      } catch {
        /* storage full or blocked: nothing to remember */
      }
    }
    return list;
  } catch {
    return [];
  }
}

const request = fetchFeed();

export function loadInstagram() {
  return request;
}
