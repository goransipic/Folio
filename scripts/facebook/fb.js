#!/usr/bin/env node
// Publish posts to our Facebook Pages (Folio Dizajn, SaljiDalje) through the Graph API.
//
// Tokens are read from files outside the repo, never from the command line or the repo:
//   ~/.config/folio/fb_page_token              Folio Dizajn Page token
//   ~/.config/folio/fb_page_token_saljidalje   SaljiDalje Page token
//   ~/.config/folio/fb_user_token              short-lived user token, input for `extend`
//   ~/.config/folio/fb_app_secret              App Secret of the "Folio poster" app
//
// Usage (--page defaults to folio):
//   node scripts/facebook/fb.js check [--page folio|saljidalje]
//   node scripts/facebook/fb.js post [posts.json] [--page ...]            # dry run
//   node scripts/facebook/fb.js post [posts.json] [--page ...] --publish
//   node scripts/facebook/fb.js extend    # turn fb_user_token into non-expiring Page
//                                         # tokens for every Page it can reach
//
// Without a posts file, each Page uses its own: posts.json (folio),
// posts-saljidalje.json (saljidalje).
//
// posts.json is an array of:
//   { "message": "...", "link": "https://...", "image": "assets/images/x.png",
//     "schedule": "2026-12-20T10:00:00+01:00" }
// "link", "image" and "schedule" are optional. "schedule" must be 10 minutes to
// 30 days ahead; such posts appear under Scheduled in Meta Business Suite.

const fs = require('fs');
const os = require('os');
const path = require('path');

const CONFIG_DIR = path.join(os.homedir(), '.config/folio');
// Graph API Page IDs. These differ from the facebook.com/profile.php?id=... URL
// ids, which the API does not accept.
const PAGES = {
  folio: {
    id: '1227036610495275',
    name: 'Folio Dizajn',
    tokenFile: path.join(CONFIG_DIR, 'fb_page_token'),
    posts: path.join(__dirname, 'posts.json'),
  },
  saljidalje: {
    id: '1217416128120089',
    name: 'SaljiDalje',
    tokenFile: path.join(CONFIG_DIR, 'fb_page_token_saljidalje'),
    posts: path.join(__dirname, 'posts-saljidalje.json'),
  },
};
const USER_TOKEN_FILE = path.join(CONFIG_DIR, 'fb_user_token');
const GRAPH = `https://graph.facebook.com/${process.env.FB_GRAPH_VERSION || 'v27.0'}`;
const ROOT = path.resolve(__dirname, '../..');
const APP_ID = '1116935921349674'; // "Folio poster" Meta app
const SECRET_FILE = path.join(CONFIG_DIR, 'fb_app_secret');

function readSecretFile(file, what) {
  if (!fs.existsSync(file)) throw new Error(`No ${what} at ${file}. Save it there first.`);
  const value = fs.readFileSync(file, 'utf8').trim();
  if (!value) throw new Error(`${file} is empty.`);
  return value;
}

async function graph(method, endpoint, token, body) {
  const url = new URL(GRAPH + endpoint);
  let init = { method };
  if (method === 'GET') {
    url.searchParams.set('access_token', token);
  } else {
    body.append('access_token', token);
    init.body = body;
  }
  const res = await fetch(url, init);
  const json = await res.json();
  if (json.error) {
    // Never echo the token: Graph errors don't include it, but be explicit.
    const e = json.error;
    throw new Error(`${e.type || 'Error'} ${e.code || ''}${e.error_subcode ? '/' + e.error_subcode : ''}: ${e.message}`);
  }
  return json;
}

// Returns a Page token for `page`. The token passed in may be that Page's
// token itself, or a user token of a Page admin, which is exchanged in memory.
// No token is ever printed.
async function pageToken(page, token = readSecretFile(page.tokenFile, `${page.name} token`)) {
  const me = await graph('GET', '/me?fields=id,name', token);
  if (me.id === page.id) return { token, name: me.name, via: 'Page token' };
  const accounts = await graph('GET', '/me/accounts?fields=id,name,access_token&limit=100', token);
  let found = (accounts.data || []).find((p) => p.id === page.id);
  if (!found) {
    // Pages managed through a business portfolio don't appear in /me/accounts.
    const direct = await graph('GET', `/${page.id}?fields=id,name,access_token`, token).catch(() => null);
    if (direct && direct.access_token) found = direct;
  }
  if (!found || !found.access_token) {
    throw new Error(`The token (for "${me.name}") has no access to the ${page.name} Page (${page.id}). ` +
      `Regenerate it with pages_show_list, pages_manage_posts and business_management, and allow the ${page.name} Page.`);
  }
  return { token: found.access_token, name: found.name, via: `user token of "${me.name}"` };
}

// Short-lived user token -> long-lived user token (60 days) -> Page tokens.
// A Page token fetched with a long-lived user token does not expire.
// Saves one token file per Page the user token can reach; no token is printed.
async function extend() {
  const secret = readSecretFile(SECRET_FILE, 'App Secret (App settings > Basic > App secret)');
  const short = readSecretFile(USER_TOKEN_FILE, 'user token (generate it in Graph API Explorer)');
  const url = new URL(GRAPH + '/oauth/access_token');
  url.searchParams.set('grant_type', 'fb_exchange_token');
  url.searchParams.set('client_id', APP_ID);
  url.searchParams.set('client_secret', secret);
  url.searchParams.set('fb_exchange_token', short);
  const res = await (await fetch(url)).json();
  if (res.error) throw new Error(`Token exchange failed: ${res.error.message}`);
  const longUser = res.access_token;

  let saved = 0;
  for (const page of Object.values(PAGES)) {
    let pageTok, name;
    try {
      ({ token: pageTok, name } = await pageToken(page, longUser));
    } catch (e) {
      console.log(`Skipped ${page.name}: ${e.message}`);
      continue;
    }
    const dbg = new URL(GRAPH + '/debug_token');
    dbg.searchParams.set('input_token', pageTok);
    dbg.searchParams.set('access_token', `${APP_ID}|${secret}`);
    const info = (await (await fetch(dbg)).json()).data || {};

    fs.writeFileSync(page.tokenFile, pageTok + '\n', { mode: 0o600 });
    fs.chmodSync(page.tokenFile, 0o600);
    const exp = info.expires_at ? new Date(info.expires_at * 1000).toISOString() : 'never';
    console.log(`Saved a ${info.type || 'PAGE'} token for "${name}" to ${page.tokenFile}. Expires: ${exp}.`);
    saved++;
  }
  if (!saved) throw new Error('No Page tokens were saved.');
}

async function check(page) {
  const { token, name, via } = await pageToken(page);
  const me = await graph('GET', '/me?fields=id,name', token);
  console.log(`OK: posting as Page "${me.name || name}" (${me.id}), obtained from ${via}.`);
}

function toUnix(schedule) {
  const t = Math.floor(new Date(schedule).getTime() / 1000);
  if (Number.isNaN(t)) throw new Error(`Bad schedule date: ${schedule}`);
  const now = Date.now() / 1000;
  if (t < now + 600 || t > now + 30 * 86400) {
    throw new Error(`schedule ${schedule} must be 10 minutes to 30 days from now`);
  }
  return t;
}

async function post(page, file, publish) {
  const posts = JSON.parse(fs.readFileSync(file, 'utf8'));
  posts.forEach((p, i) => {
    if (!p.message) throw new Error(`Post ${i + 1} has no message`);
    if (p.image && !fs.existsSync(path.resolve(ROOT, p.image))) throw new Error(`Post ${i + 1}: image not found: ${p.image}`);
    if (p.image && p.link) throw new Error(`Post ${i + 1}: use image or link, not both (put the URL in the message)`);
    if (p.schedule) toUnix(p.schedule);
  });

  if (!publish) {
    posts.forEach((p, i) => {
      console.log(`--- Post ${i + 1}${p.image ? ' [image: ' + p.image + ']' : ''}${p.link ? ' [link: ' + p.link + ']' : ''}${p.schedule ? ' [scheduled: ' + p.schedule + ']' : ' [publishes immediately]'}`);
      console.log(p.message + '\n');
    });
    console.log(`Dry run for ${page.name}: ${posts.length} post(s). Nothing was sent. Add --publish to post them.`);
    return;
  }

  const { token } = await pageToken(page);
  for (const [i, p] of posts.entries()) {
    const form = new FormData();
    let endpoint = `/${page.id}/feed`;
    if (p.image) {
      endpoint = `/${page.id}/photos`;
      form.append('caption', p.message);
      const abs = path.resolve(ROOT, p.image);
      form.append('source', await fs.openAsBlob(abs), path.basename(abs));
    } else {
      form.append('message', p.message);
      if (p.link) form.append('link', p.link);
    }
    if (p.schedule) {
      form.append('published', 'false');
      form.append('scheduled_publish_time', String(toUnix(p.schedule)));
    }
    const r = await graph('POST', endpoint, token, form);
    console.log(`${page.name} post ${i + 1}: ${p.schedule ? 'scheduled for ' + p.schedule : 'published'} (id ${r.post_id || r.id})`);
  }
}

(async () => {
  const [cmd, ...rest] = process.argv.slice(2);
  const publish = rest.includes('--publish');
  let pageKey = 'folio';
  const args = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--page') pageKey = rest[++i];
    else if (rest[i].startsWith('--page=')) pageKey = rest[i].slice(7);
    else if (!rest[i].startsWith('--')) args.push(rest[i]);
  }
  const page = PAGES[pageKey];
  if (!page) throw new Error(`Unknown --page "${pageKey}". Use one of: ${Object.keys(PAGES).join(', ')}`);
  if (cmd === 'check') return check(page);
  if (cmd === 'extend') return extend();
  if (cmd === 'post') return post(page, args[0] || page.posts, publish);
  console.log('Usage: node scripts/facebook/fb.js check | extend | post [posts.json] [--page folio|saljidalje] [--publish]');
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
