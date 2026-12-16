#!/usr/bin/env node
// Creates the Folio Dizajn website-traffic campaign through Meta's Marketing API.
// Everything is created PAUSED: nothing spends until a person switches it on
// in Ads Manager.
//
// Token: a user token with ads_management, ads_read, business_management,
// pages_show_list and pages_read_engagement, saved as plain text to
// ~/.config/folio/fb_ads_token. It is never printed.
//
//   node scripts/facebook/ads.js check    # read-only checks
//   node scripts/facebook/ads.js create   # create the paused campaign, ad set and ads
//
// Created ids are kept in ~/.config/folio/folio_ads_state.json, so a re-run
// after an error continues where it stopped instead of making duplicates.

const fs = require('fs');
const os = require('os');
const path = require('path');

const CONFIG_DIR = path.join(os.homedir(), '.config', 'folio');
const TOKEN_FILE = path.join(CONFIG_DIR, 'fb_ads_token');
const STATE_FILE = path.join(CONFIG_DIR, 'folio_ads_state.json');
const GRAPH = `https://graph.facebook.com/${process.env.FB_GRAPH_VERSION || 'v27.0'}`;
const DIR = __dirname;

const ACCOUNT = 'act_1163889909955733'; // "Folio Dizajn Ads", portfolio 1072739745198998
const PAGE_ID = '1227036610495275'; // Folio Dizajn Facebook Page
const ADVERTISER = 'Folio-dizajn, vl. Goran Sipic'; // EU DSA beneficiary and payer
const SITE = 'https://folio-dizajn.hr/';
const UTM = 'utm_source=facebook&utm_medium=paid&utm_campaign=folio_traffic';

const CAMPAIGN = {
  name: 'Folio Dizajn - promet na web (HR)',
  dailyBudget: 500, // euro cents: 5 EUR a day
};
const ADSET = {
  name: 'Hrvatska 25-65',
  targeting: {
    geo_locations: { countries: ['HR'] },
    age_min: 25,
    age_max: 65,
    targeting_automation: { advantage_audience: 0 },
  },
};

const ADS = [
  {
    key: 'web',
    name: 'Web stranice od 100 EUR',
    image: 'images/post-14.png',
    link: `${SITE}?${UTM}&utm_content=web`,
    text: 'Kad netko čuje za vaš posao, prvo što napravi je – potraži vas na internetu. 🔎 Ako vas ne pronađe, pronaći će konkurenciju.\n\nModerna, responzivna web stranica prilagođena vašem poslovanju – već od 100 €. Zatražite besplatnu ponudu!',
    headline: 'Web stranica već od 100 €',
    description: 'Besplatna ponuda, bez obveze',
  },
  {
    key: 'shop',
    name: 'Web trgovina od 500 EUR',
    image: 'images/post-17.png',
    link: `${SITE}?${UTM}&utm_content=shop`,
    text: '🛒 Prodajte online 24 sata dnevno, 7 dana u tjednu.\n\nWeb trgovina s katalogom proizvoda, košaricom i online plaćanjem – već od 500 €. Javite nam se za besplatnu ponudu!',
    headline: 'Web trgovina već od 500 €',
    description: 'Besplatna ponuda, bez obveze',
  },
];

function token() {
  if (!fs.existsSync(TOKEN_FILE)) throw new Error(`No token at ${TOKEN_FILE}.`);
  const m = fs.readFileSync(TOKEN_FILE, 'utf8').match(/EAA[A-Za-z0-9]+/);
  if (!m) throw new Error(`${TOKEN_FILE} has no EAA... token in it.`);
  return m[0];
}

async function graph(method, endpoint, params = {}, form) {
  const url = new URL(GRAPH + endpoint);
  const init = { method };
  if (method === 'GET') {
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    url.searchParams.set('access_token', token());
  } else {
    const body = form || new FormData();
    for (const [k, v] of Object.entries(params)) body.append(k, typeof v === 'string' ? v : JSON.stringify(v));
    body.append('access_token', token());
    init.body = body;
  }
  const json = await (await fetch(url, init)).json();
  if (json.error) {
    const e = json.error;
    const detail = [e.error_user_title, e.error_user_msg].filter(Boolean).join(': ');
    throw new Error(`${e.code || ''}${e.error_subcode ? '/' + e.error_subcode : ''} ${e.message}${detail ? ' | ' + detail : ''}`);
  }
  return json;
}

const loadState = () => (fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) : {});
function saveState(s) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
}

async function check() {
  const STATUS = { 1: 'ACTIVE', 2: 'DISABLED', 3: 'UNSETTLED', 7: 'PENDING_RISK_REVIEW', 9: 'IN_GRACE_PERIOD', 101: 'CLOSED' };
  const a = await graph('GET', `/${ACCOUNT}`, { fields: 'name,account_status,disable_reason,currency,timezone_name,business,funding_source_details' });
  console.log(`Ad account: ${a.name} (${ACCOUNT}), ${STATUS[a.account_status] || a.account_status}${a.disable_reason ? `, disable reason ${a.disable_reason}` : ''}`);
  console.log(`  ${a.currency}, ${a.timezone_name}, portfolio: ${a.business ? a.business.name : 'none'}`);
  console.log(`  Payment method: ${a.funding_source_details ? a.funding_source_details.display_string || 'set' : 'NONE (add a card in Ads Manager before switching ads on)'}`);
  const page = await graph('GET', `/${PAGE_ID}`, { fields: 'name' }).catch((e) => ({ error: e.message }));
  console.log(`Page: ${page.name || 'NOT reachable: ' + page.error}`);
  return a.account_status === 1 && !page.error;
}

async function create() {
  if (!(await check())) throw new Error('Fix the items above first; nothing was created.');
  const all = loadState();
  const s = (all[ACCOUNT] = all[ACCOUNT] || {});
  const save = () => saveState(all);

  if (!s.campaign) {
    const r = await graph('POST', `/${ACCOUNT}/campaigns`, {
      name: CAMPAIGN.name,
      objective: 'OUTCOME_TRAFFIC',
      status: 'PAUSED',
      special_ad_categories: [],
      daily_budget: String(CAMPAIGN.dailyBudget),
      bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
    });
    s.campaign = r.id;
    save();
    console.log(`Created campaign ${CAMPAIGN.name} (${r.id})`);
  }
  if (!s.adset) {
    const r = await graph('POST', `/${ACCOUNT}/adsets`, {
      name: ADSET.name,
      campaign_id: s.campaign,
      status: 'PAUSED',
      billing_event: 'IMPRESSIONS',
      optimization_goal: 'LINK_CLICKS',
      destination_type: 'WEBSITE',
      targeting: ADSET.targeting,
      dsa_beneficiary: ADVERTISER,
      dsa_payor: ADVERTISER,
    });
    s.adset = r.id;
    save();
    console.log(`Created ad set ${ADSET.name} (${r.id})`);
  }
  s.ads = s.ads || {};
  for (const ad of ADS) {
    const a = (s.ads[ad.key] = s.ads[ad.key] || {});
    if (!a.imageHash) {
      const form = new FormData();
      form.append('filename', new Blob([fs.readFileSync(path.join(DIR, ad.image))], { type: 'image/png' }), path.basename(ad.image));
      const r = await graph('POST', `/${ACCOUNT}/adimages`, {}, form);
      a.imageHash = Object.values(r.images)[0].hash;
      save();
    }
    if (!a.creative) {
      const r = await graph('POST', `/${ACCOUNT}/adcreatives`, {
        name: ad.name,
        object_story_spec: {
          page_id: PAGE_ID,
          link_data: {
            link: ad.link,
            image_hash: a.imageHash,
            message: ad.text,
            name: ad.headline,
            description: ad.description,
            call_to_action: { type: 'GET_QUOTE', value: { link: ad.link } },
          },
        },
      });
      a.creative = r.id;
      save();
    }
    if (!a.ad) {
      const r = await graph('POST', `/${ACCOUNT}/ads`, {
        name: ad.name,
        adset_id: s.adset,
        creative: { creative_id: a.creative },
        status: 'PAUSED',
      });
      a.ad = r.id;
      save();
      console.log(`Created ad ${ad.name} (${r.id})`);
    }
  }
  console.log('\nDone. Everything is PAUSED. Review it in Ads Manager and switch it on there.');
}

const run = { check, create }[process.argv[2]];
if (!run) {
  console.log('Usage: node scripts/facebook/ads.js check|create');
  process.exit(1);
}
run().catch((e) => {
  console.error('Error:', e.message);
  process.exit(1);
});
