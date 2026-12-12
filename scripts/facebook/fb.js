#!/usr/bin/env node
// Publish posts to the Folio Dizajn Facebook Page through the Graph API.
//
// The Page access token is read from a file outside the repo, never from the
// command line or the repo:
//   ~/.config/folio/fb_page_token   (override with FB_TOKEN_FILE)
//
// Usage:
//   node scripts/facebook/fb.js check                 # verify the token, prints the Page name only
//   node scripts/facebook/fb.js post [posts.json]     # dry run: shows what would be posted
//   node scripts/facebook/fb.js post [posts.json] --publish
//   node scripts/facebook/fb.js extend                # swap the saved short-lived token for a
//                                                     # non-expiring Page token (needs the App Secret in
//                                                     # ~/.config/folio/fb_app_secret)
//
// posts.json is an array of:
//   { "message": "...", "link": "https://...", "image": "assets/images/x.png",
//     "schedule": "2026-12-20T10:00:00+01:00" }
// "link", "image" and "schedule" are optional. "schedule" must be 10 minutes to
// 30 days ahead; such posts appear under Scheduled in Meta Business Suite.

const fs = require('fs');
const os = require('os');
const path = require('path');

// Graph API ID of the Page (the facebook.com/profile.php?id=61592526395306 URL id is not accepted by the API).
const PAGE_ID = '1227036610495275';
const GRAPH = `https://graph.facebook.com/${process.env.FB_GRAPH_VERSION || 'v27.0'}`;
const TOKEN_FILE = process.env.FB_TOKEN_FILE || path.join(os.homedir(), '.config/folio/fb_page_token');
const ROOT = path.resolve(__dirname, '../..');
const APP_ID = '1116935921349674'; // "Folio poster" Meta app
const SECRET_FILE = process.env.FB_SECRET_FILE || path.join(os.homedir(), '.config/folio/fb_app_secret');

function readToken() {
  if (!fs.existsSync(TOKEN_FILE)) {
    console.error(`No token file at ${TOKEN_FILE}. Save the Page access token there first.`);
    process.exit(1);
  }
  const token = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
  if (!token) {
    console.error(`${TOKEN_FILE} is empty.`);
    process.exit(1);
  }
  return token;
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

// Returns a Page token for PAGE_ID. The saved token may be the Page token
// itself, or a user token of a Page admin, which is exchanged in memory via
// /me/accounts. Neither token is ever printed.
async function pageToken(token = readToken()) {
  const me = await graph('GET', '/me?fields=id,name', token);
  if (me.id === PAGE_ID) return { token, name: me.name, via: 'Page token' };
  const accounts = await graph('GET', '/me/accounts?fields=id,name,access_token&limit=100', token);
  let page = (accounts.data || []).find((p) => p.id === PAGE_ID);
  if (!page) {
    // Pages managed through a business portfolio don't appear in /me/accounts.
    const direct = await graph('GET', `/${PAGE_ID}?fields=id,name,access_token`, token).catch(() => null);
    if (direct && direct.access_token) page = direct;
  }
  if (!page || !page.access_token) {
    throw new Error(`The saved token (for "${me.name}") has no access to Page ${PAGE_ID}. ` +
      'Regenerate it with pages_show_list and pages_manage_posts, and allow the Folio Dizajn Page.');
  }
  return { token: page.access_token, name: page.name, via: `user token of "${me.name}"` };
}

// Short-lived user token -> long-lived user token (60 days) -> Page token.
// A Page token fetched with a long-lived user token does not expire.
// The result overwrites TOKEN_FILE; no token is printed.
async function extend() {
  if (!fs.existsSync(SECRET_FILE)) {
    console.error(`No App Secret at ${SECRET_FILE}. Save it there first (App settings > Basic > App secret).`);
    process.exit(1);
  }
  const secret = fs.readFileSync(SECRET_FILE, 'utf8').trim();
  const short = readToken();
  const url = new URL(GRAPH + '/oauth/access_token');
  url.searchParams.set('grant_type', 'fb_exchange_token');
  url.searchParams.set('client_id', APP_ID);
  url.searchParams.set('client_secret', secret);
  url.searchParams.set('fb_exchange_token', short);
  const res = await (await fetch(url)).json();
  if (res.error) throw new Error(`Token exchange failed: ${res.error.message}`);
  const { token: pageTok, name } = await pageToken(res.access_token);

  const dbg = new URL(GRAPH + '/debug_token');
  dbg.searchParams.set('input_token', pageTok);
  dbg.searchParams.set('access_token', `${APP_ID}|${secret}`);
  const info = (await (await fetch(dbg)).json()).data || {};

  fs.writeFileSync(TOKEN_FILE, pageTok + '\n', { mode: 0o600 });
  fs.chmodSync(TOKEN_FILE, 0o600);
  const exp = info.expires_at ? new Date(info.expires_at * 1000).toISOString() : 'never';
  console.log(`Saved a ${info.type || 'PAGE'} token for "${name}" to ${TOKEN_FILE}. Expires: ${exp}.`);
}

async function check() {
  const { token, name, via } = await pageToken();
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

async function post(file, publish) {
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
    console.log(`Dry run: ${posts.length} post(s). Nothing was sent. Add --publish to post them.`);
    return;
  }

  const { token } = await pageToken();
  for (const [i, p] of posts.entries()) {
    const form = new FormData();
    let endpoint = `/${PAGE_ID}/feed`;
    if (p.image) {
      endpoint = `/${PAGE_ID}/photos`;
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
    console.log(`Post ${i + 1}: ${p.schedule ? 'scheduled for ' + p.schedule : 'published'} (id ${r.post_id || r.id})`);
  }
}

(async () => {
  const [cmd, ...rest] = process.argv.slice(2);
  const publish = rest.includes('--publish');
  const file = rest.find((a) => !a.startsWith('--')) || path.join(__dirname, 'posts.json');
  if (cmd === 'check') return check();
  if (cmd === 'extend') return extend();
  if (cmd === 'post') return post(file, publish);
  console.log('Usage: node scripts/facebook/fb.js check | extend | post [posts.json] [--publish]');
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
