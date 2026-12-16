// Static site plus a small Instagram feed.
//
// Everything in ./dist is served by the asset binding before this Worker runs,
// so only paths with no matching file, such as /api/instagram, reach fetch().
//
// GET /api/instagram            the latest posts as JSON, cached at the edge
// GET /api/instagram/media/<id> one post's image, proxied so the page can draw
//                               it in WebGL without cross-origin trouble
//
// Setup (once): add the account's long-lived Instagram access token as the
// Worker secret IG_TOKEN. A daily cron refreshes it before its 60 days run
// out; with a KV namespace bound as IG_STATE, the refreshed token is kept
// there and used in place of the secret.

const GRAPH = 'https://graph.instagram.com';
const FIELDS = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp';
const POSTS = 30;
const FEED_TTL = 15 * 60; // how long a fetched feed is served before asking again
const STALE_TTL = 7 * 24 * 60 * 60; // the last good feed, used if Instagram fails
const IMAGE_TTL = 24 * 60 * 60;
const FEED_KEY = 'https://ohho.space/__instagram/feed';
const STALE_KEY = 'https://ohho.space/__instagram/feed-last-good';

const json = (body, status = 200, maxAge = 300) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': `public, max-age=${maxAge}`
    }
  });

async function accessToken(env) {
  const stored = env.IG_STATE ? await env.IG_STATE.get('token') : null;
  return stored || env.IG_TOKEN || null;
}

// The posts, each with the URL Instagram serves its picture from. Those URLs
// are signed and expire, so they stay inside the Worker and the page only
// ever sees /api/instagram/media/<id>.
async function fetchPosts(env) {
  const token = await accessToken(env);
  if (!token) return null;
  const url = `${GRAPH}/me/media?fields=${FIELDS}&limit=${POSTS}&access_token=${encodeURIComponent(token)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Instagram answered ${res.status}`);
  const { data = [] } = await res.json();
  return data
    .map(m => ({
      id: String(m.id),
      type: m.media_type,
      source: m.media_type === 'VIDEO' ? m.thumbnail_url : m.media_url,
      permalink: m.permalink,
      caption: m.caption || '',
      timestamp: m.timestamp
    }))
    .filter(m => m.source && /^\d+$/.test(m.id));
}

async function readCached(key) {
  const hit = await caches.default.match(key);
  return hit ? hit.json() : null;
}

function writeCached(ctx, key, posts, ttl) {
  const res = new Response(JSON.stringify(posts), {
    headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${ttl}` }
  });
  ctx.waitUntil(caches.default.put(key, res));
}

async function getPosts(env, ctx) {
  const fresh = await readCached(FEED_KEY);
  if (fresh) return fresh;
  try {
    const posts = await fetchPosts(env);
    if (posts === null) return null;
    writeCached(ctx, FEED_KEY, posts, FEED_TTL);
    writeCached(ctx, STALE_KEY, posts, STALE_TTL);
    return posts;
  } catch (err) {
    console.error('instagram feed', err);
    return readCached(STALE_KEY);
  }
}

async function feed(env, ctx) {
  const posts = await getPosts(env, ctx);
  if (!posts) return json({ items: [] }, 503, 60);
  const items = posts.map(({ id, type, permalink, caption, timestamp }) => ({
    id,
    type,
    image: `/api/instagram/media/${id}`,
    permalink,
    caption,
    timestamp
  }));
  return json({ items }, 200, 300);
}

async function media(id, request, env, ctx) {
  const cache = caches.default;
  const hit = await cache.match(request);
  if (hit) return hit;

  // only pictures from the account's own feed are proxied
  const posts = await getPosts(env, ctx);
  const post = posts && posts.find(p => p.id === id);
  if (!post) return new Response('Not found', { status: 404 });

  const upstream = await fetch(post.source);
  if (!upstream.ok) return new Response('Image unavailable', { status: 502 });
  const res = new Response(upstream.body, {
    headers: {
      'content-type': upstream.headers.get('content-type') || 'image/jpeg',
      'cache-control': `public, max-age=${IMAGE_TTL}`
    }
  });
  ctx.waitUntil(cache.put(request, res.clone()));
  return res;
}

// A long-lived token lasts 60 days from its last refresh; refreshing it every
// day keeps it alive indefinitely.
async function refreshToken(env) {
  const token = await accessToken(env);
  if (!token) return;
  const res = await fetch(
    `${GRAPH}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(token)}`
  );
  if (!res.ok) {
    console.error('instagram token refresh', res.status, await res.text());
    return;
  }
  const { access_token: next } = await res.json();
  if (next && env.IG_STATE) await env.IG_STATE.put('token', next);
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (request.method === 'GET' || request.method === 'HEAD') {
      if (pathname === '/api/instagram') return feed(env, ctx);
      const m = pathname.match(/^\/api\/instagram\/media\/(\d+)$/);
      if (m) return media(m[1], request, env, ctx);
    }
    return env.ASSETS.fetch(request);
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(refreshToken(env));
  }
};
