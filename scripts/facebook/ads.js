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
//   node scripts/facebook/ads.js variants # one paused ad with all images and texts as variants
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
  dailyBudget: 100, // euro cents: 1 EUR a day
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
  {
    key: 'price',
    name: 'Koliko kosta web stranica',
    image: 'images/post-23.png',
    link: `${SITE}cijene.html?${UTM}&utm_content=price`,
    text: 'Koliko košta web stranica? 💶\n\nIzrada web stranice počinje od 100 €, a web trgovine od 500 €. Opseg, cijenu i rokove dogovaramo pisanom ponudom prije početka rada – ponuda je besplatna i ne obvezuje vas.',
    headline: 'Web stranice od 100 €, trgovine od 500 €',
    description: 'Pogledajte cijene',
  },
  {
    key: 'seo',
    name: 'SEO i dizajn od 100 EUR',
    image: 'images/post-19.png',
    link: `${SITE}?${UTM}&utm_content=seo`,
    text: 'Budite vidljivi i prepoznatljivi. 🎯\n\n📈 SEO optimizacija – od 100 €: bolja vidljivost na Googleu.\n🎨 Grafički dizajn – od 100 €: logo, boje i stil koji grade povjerenje.\n\nPonuda je besplatna i ne obvezuje vas.',
    headline: 'SEO i grafički dizajn od 100 €',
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

// One ad with variants (dynamic creative): every image of ADS in a single ad,
// in its own ad set, since dynamic creative must be set when an ad set is
// created. Meta mixes images and texts freely, so the texts and headlines must
// fit every image: none names a single service's price (v1 paired the web shop
// image with "Web stranica od 100 EUR"). One link for all variants.
// A running ad's images and texts cannot be changed: bump `key` and the names to
// make a new ad set, then pause or delete the old one.
const VARIANTS = {
  key: 'variants2',
  adset: 'Hrvatska 25-65 - varijante 2',
  ad: 'Folio - varijante 2 (slike i tekstovi)',
  link: `${SITE}?${UTM}&utm_content=variants`,
  bodies: [
    'Kad netko čuje za vaš posao, prvo što napravi je – potraži vas na internetu. 🔎 Ako vas ne pronađe, pronaći će konkurenciju.\n\nIzrađujemo web stranice (od 100 €) i web trgovine (od 500 €). Zatražite besplatnu ponudu!',
    '💻 Web stranice od 100 €\n🛒 Web trgovine od 500 €\n📈 SEO i 🎨 grafički dizajn od 100 €\n\nOpseg, cijenu i rokove dogovaramo pisanom ponudom – ponuda je besplatna i ne obvezuje vas.',
    'Moderna web stranica ili web trgovina po vašoj mjeri – izgleda i radi dobro na mobitelu, tabletu i računalu. 📱💻\n\nJavite nam se za besplatnu ponudu.',
    'Budite vidljivi i prepoznatljivi. 🎯 Web stranice, web trgovine, SEO optimizacija i grafički dizajn – sve na jednom mjestu.\n\nPonuda je besplatna i ne obvezuje vas.',
  ],
  titles: [
    'Zatražite besplatnu ponudu',
    'Web stranice, trgovine, SEO i dizajn',
    'Vaš posao, vidljiv na internetu',
    'Folio – kreativna agencija',
  ],
  descriptions: ['Besplatna ponuda, bez obveze'],
};

async function variants() {
  if (!(await check())) throw new Error('Fix the items above first; nothing was created.');
  const all = loadState();
  const s = all[ACCOUNT];
  if (!s || !s.campaign || !s.ads) throw new Error('Run create first: variants reuses its campaign and images.');
  const v = (s[VARIANTS.key] = s[VARIANTS.key] || {});
  const save = () => saveState(all);
  const hashes = ADS.map((ad) => s.ads[ad.key] && s.ads[ad.key].imageHash).filter(Boolean);
  if (hashes.length !== ADS.length) throw new Error('Some images are not uploaded yet; run create first.');

  if (!v.adset) {
    const r = await graph('POST', `/${ACCOUNT}/adsets`, {
      name: VARIANTS.adset,
      campaign_id: s.campaign,
      status: 'PAUSED',
      billing_event: 'IMPRESSIONS',
      optimization_goal: 'LINK_CLICKS',
      destination_type: 'WEBSITE',
      is_dynamic_creative: true,
      targeting: ADSET.targeting,
      dsa_beneficiary: ADVERTISER,
      dsa_payor: ADVERTISER,
    });
    v.adset = r.id;
    save();
    console.log(`Created ad set ${VARIANTS.adset} (${r.id})`);
  }
  if (!v.creative) {
    const r = await graph('POST', `/${ACCOUNT}/adcreatives`, {
      name: VARIANTS.ad,
      object_story_spec: { page_id: PAGE_ID },
      asset_feed_spec: {
        images: hashes.map((hash) => ({ hash })),
        bodies: VARIANTS.bodies.map((text) => ({ text })),
        titles: VARIANTS.titles.map((text) => ({ text })),
        descriptions: VARIANTS.descriptions.map((text) => ({ text })),
        link_urls: [{ website_url: VARIANTS.link }],
        call_to_action_types: ['GET_QUOTE'],
        ad_formats: ['SINGLE_IMAGE'],
      },
    });
    v.creative = r.id;
    save();
  }
  if (!v.ad) {
    const r = await graph('POST', `/${ACCOUNT}/ads`, {
      name: VARIANTS.ad,
      adset_id: v.adset,
      creative: { creative_id: v.creative },
      status: 'PAUSED',
    });
    v.ad = r.id;
    save();
    console.log(`Created ad ${VARIANTS.ad} (${r.id})`);
  }
  console.log('\nDone. The ad set and ad are PAUSED. Switch them on, and pause the old ad set, in Ads Manager.');
}

const run = { check, create, variants }[process.argv[2]];
if (!run) {
  console.log('Usage: node scripts/facebook/ads.js check|create|variants');
  process.exit(1);
}
run().catch((e) => {
  console.error('Error:', e.message);
  process.exit(1);
});
