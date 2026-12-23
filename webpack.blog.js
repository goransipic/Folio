// Blog articles: read from content/blog.<lang>.json and turned into template data.
//
// An article goes live on its `date` (Zagreb time). The site is rebuilt every morning
// (see .github/workflows), so articles appear on their day without a new commit.
// Set BLOG_SHOW_ALL=1 to build every article regardless of date (for previewing).
//
// Article body blocks: {p}, {h}, {ul: [...]}, {ol: [...]}, {code, lang}, {tip}.
// Inline text: **bold**, `code`, [text](url).
const fs = require('fs');
const path = require('path');

const SITE = 'https://folio-dizajn.hr/';
const MONTHS = {
  hr: ['siječnja', 'veljače', 'ožujka', 'travnja', 'svibnja', 'lipnja', 'srpnja', 'kolovoza', 'rujna', 'listopada', 'studenoga', 'prosinca'],
};

const escape = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Inline formatting on already-escaped text. Links to articles that are not live yet become plain text.
const inline = (text, live) => escape(text)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (m, label, href) => {
    const slug = href.replace(/\.html$/, '');
    if (!/^https?:/.test(href) && live.all.has(slug) && !live.published.has(slug)) return label;
    return `<a href="${href}">${label}</a>`;
  });

const renderBody = (blocks, live) => blocks.map((b) => {
  if (b.p !== undefined) return `<p>${inline(b.p, live)}</p>`;
  if (b.h !== undefined) return `<h2 class="h4 mt-5 mb-3">${inline(b.h, live)}</h2>`;
  if (b.ul) return `<ul>${b.ul.map((i) => `<li>${inline(i, live)}</li>`).join('')}</ul>`;
  if (b.ol) return `<ol>${b.ol.map((i) => `<li>${inline(i, live)}</li>`).join('')}</ol>`;
  if (b.code !== undefined) return `<pre class="blog-code"><code class="language-${escape(b.lang || 'text')}">${escape(b.code)}</code></pre>`;
  if (b.tip !== undefined) return `<div class="blog-tip"><i class="bi bi-lightbulb text-primary me-2"></i>${inline(b.tip, live)}</div>`;
  throw new Error(`Unknown blog block: ${JSON.stringify(b)}`);
}).join('\n');

const plainText = (blocks) => blocks.map((b) => [b.p, b.h, b.tip, ...(b.ul || []), ...(b.ol || [])].filter(Boolean).join(' ')).join(' ');

const todayInZagreb = () => new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Zagreb'}).format(new Date());

function loadBlog(lang) {
  const file = path.resolve(__dirname, 'content', `blog.${lang}.json`);
  if (!fs.existsSync(file)) return [];
  const all = JSON.parse(fs.readFileSync(file, 'utf-8'));
  const today = todayInZagreb();
  const showAll = !!process.env.BLOG_SHOW_ALL;
  const posts = all
    .map((a, i) => ({...a, order: i}))
    .filter((a) => showAll || a.date <= today)
    .sort((a, b) => (b.date.localeCompare(a.date)) || (a.order - b.order));
  const live = {all: new Set(all.map((a) => a.slug)), published: new Set(posts.map((a) => a.slug))};
  const months = MONTHS[lang] || MONTHS.hr;

  return posts.map((a) => {
    const [y, m, d] = a.date.split('-').map(Number);
    const words = plainText(a.body).split(/\s+/).length + a.body.filter((b) => b.code).reduce((n, b) => n + b.code.split(/\s+/).length, 0);
    const url = `${a.slug}.html`;
    return {
      ...a,
      url,
      pageTitle: `${a.seoTitle || a.title} | Folio`,
      canonical: SITE + url,
      imageAbs: SITE + a.image,
      dateLabel: `${d}. ${months[m - 1]} ${y}.`,
      readMinutes: Math.max(1, Math.round(words / 200)),
      html: renderBody(a.body, live),
      jsonLd: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: a.title,
        description: a.excerpt,
        image: SITE + a.image,
        datePublished: a.date,
        inLanguage: lang,
        url: SITE + url,
        author: {'@type': 'Organization', name: 'Folio', url: SITE},
        publisher: {'@type': 'Organization', name: 'Folio', url: SITE},
      }).replace(/</g, '\\u003c'),
    };
  });
}

// Adds the live blog pages to the Croatian sitemap.xml once it has been copied into the build.
class BlogSitemapPlugin {
  apply(compiler) {
    const {Compilation, sources} = compiler.webpack;
    compiler.hooks.thisCompilation.tap('BlogSitemapPlugin', (compilation) => {
      compilation.hooks.processAssets.tap({name: 'BlogSitemapPlugin', stage: Compilation.PROCESS_ASSETS_STAGE_SUMMARIZE}, () => {
        const asset = compilation.getAsset('sitemap.xml');
        const posts = loadBlog('hr');
        if (!asset || !posts.length) return;
        const entry = (loc, lastmod, priority) =>
          `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>${priority}</priority>\n  </url>\n`;
        const extra = entry(SITE + 'blog.html', posts[0].date, '0.8') +
          posts.map((p) => entry(p.canonical, p.date, '0.7')).join('');
        const xml = asset.source.source().toString().replace('</urlset>', extra + '</urlset>');
        compilation.updateAsset('sitemap.xml', new sources.RawSource(xml));
      });
    });
  }
}

module.exports = {loadBlog, BlogSitemapPlugin};
