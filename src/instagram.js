// The Instagram feed, served by the Worker at /api/instagram (see worker/).
// Loaded once and shared by the home carousel and the AI Visuals page. Where
// there is no Worker (local dev, the preview), it resolves to an empty list.

let request = null;

export function loadInstagram() {
  if (!request) {
    request = (async () => {
      try {
        const res = await fetch('./api/instagram', { headers: { accept: 'application/json' } });
        if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return [];
        const { items } = await res.json();
        return Array.isArray(items) ? items.map(i => ({ ...i, image: i.image.replace(/^\//, '') })) : [];
      } catch {
        return [];
      }
    })();
  }
  return request;
}
