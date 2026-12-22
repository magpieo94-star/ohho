// Static site plus a small Instagram feed.
//
// Everything in ./dist is served by the asset binding before this Worker runs,
// so only paths with no matching file, such as /api/instagram, reach fetch().
//
// GET /api/instagram            the latest posts as JSON, cached at the edge
// GET /api/instagram/media/<id> one post's image, proxied so the page can draw
//                               it in WebGL without cross-origin trouble
//
// Setup (once): add the account's access token as the Worker secret IG_TOKEN.
// Two kinds of token work:
//  - a system user token from Meta's unified login ("EAA…", never expires),
//    read through graph.facebook.com for the account IG_USER_ID;
//  - an Instagram-login token ("IG…", 60 days), read through
//    graph.instagram.com. A daily cron refreshes this kind; with a KV
//    namespace bound as IG_STATE, the refreshed token is kept there.

const GRAPH = 'https://graph.instagram.com';
const FB_GRAPH = 'https://graph.facebook.com/v24.0';
const isInstagramToken = token => token.startsWith('IG');
const FIELDS = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp';
const POSTS = 30;
const FEED_TTL = 3 * 60; // after this a cached feed is fetched again
const REFRESH_WAIT_MS = 1500; // how long a visitor waits on that fetch before getting the cached copy
const STALE_TTL = 7 * 24 * 60 * 60; // how long a cached feed is kept at all
const IMAGE_TTL = 24 * 60 * 60;
const FEED_KEY = 'https://ohho.space/__instagram/feed-v2';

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
  const query = `fields=${FIELDS}&limit=${POSTS}&access_token=${encodeURIComponent(token)}`;
  let url;
  if (isInstagramToken(token)) url = `${GRAPH}/me/media?${query}`;
  else if (env.IG_USER_ID) url = `${FB_GRAPH}/${env.IG_USER_ID}/media?${query}`;
  else throw new Error('IG_USER_ID is not set');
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

// The feed is kept in this data centre's cache for a week. Within FEED_TTL it
// is served as is. After that Instagram is asked again: a quick answer is
// served (so a new post shows within minutes of being posted), a slow one is
// left to finish in the background while the cached copy is served. Visitors
// only ever wait the full fetch in a data centre that has never fetched it.
async function readCached() {
  const hit = await caches.default.match(FEED_KEY);
  return hit ? hit.json() : null;
}

function writeCached(ctx, posts) {
  const res = new Response(JSON.stringify({ fetchedAt: Date.now(), posts }), {
    headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${STALE_TTL}` }
  });
  ctx.waitUntil(caches.default.put(FEED_KEY, res));
}

async function fetchAndStore(env, ctx) {
  const posts = await fetchPosts(env);
  if (posts) writeCached(ctx, posts);
  return posts;
}

async function getPosts(env, ctx) {
  const cached = await readCached();
  if (cached && Array.isArray(cached.posts)) {
    if (Date.now() - cached.fetchedAt <= FEED_TTL * 1000) return cached.posts;
    const refresh = fetchAndStore(env, ctx).catch(err => {
      console.error('instagram feed refresh', err);
      return null;
    });
    ctx.waitUntil(refresh);
    const timeout = new Promise(resolve => setTimeout(() => resolve(null), REFRESH_WAIT_MS));
    return (await Promise.race([refresh, timeout])) || cached.posts;
  }
  try {
    return await fetchAndStore(env, ctx);
  } catch (err) {
    console.error('instagram feed', err);
    return null;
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
  return json({ items }, 200, 60);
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

// An Instagram-login token lasts 60 days from its last refresh; refreshing it every
// day keeps it alive indefinitely.
async function refreshToken(env) {
  const token = await accessToken(env);
  if (!token || !isInstagramToken(token)) return; // system user tokens never expire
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
    // A file that is missing now may only be a moment behind a fresh deploy, so
    // nobody may keep that answer (public/_headers would have it kept a year).
    const res = await env.ASSETS.fetch(request);
    if (res.status < 400) return res;
    const missing = new Response(res.body, res);
    missing.headers.set('cache-control', 'no-store');
    return missing;
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(refreshToken(env));
  }
};
