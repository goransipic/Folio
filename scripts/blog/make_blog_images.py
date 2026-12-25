"""Render the blog's article images into assets/images/blog/posts/<slug>.png.

Articles that started as Facebook posts reuse that post's image
(scripts/facebook/make_images.py); the guides get their own, drawn the same way.
Run with a Python that has Pillow, e.g. Xcode's:
    /usr/bin/python3 scripts/blog/make_blog_images.py
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "../.."))
sys.path.insert(0, os.path.join(ROOT, "scripts/facebook"))
from make_images import POSTS as FB_POSTS, render  # noqa: E402

OUT = os.path.join(ROOT, "assets/images/blog/posts")

# slug -> (theme, kicker, headline, subline, emoji, pill, decoration)
GUIDES = {
    "kako-radi-web": ("dark", "Vodič", "Kako radi web?", "Od adrese u pregledniku do gotove stranice.", "🌐", None, "ring-tr"),
    "sto-je-domena": ("light", "Vodič", "Što je domena?", "Adresa vaše web stranice – i kako odabrati pravu.", "🏷️", None, "dot-tr"),
    "sto-je-web-server-i-hosting": ("red", "Vodič", "Web server i hosting", "Gdje zapravo „živi” vaša web stranica.", "🖥️", None, "ring-br"),
    "sto-je-html": ("dark", "Vodič · HTML", "Što je HTML?", "Osnove za početnike i vaša prva stranica.", "📄", None, "dot-bl"),
    "sto-je-css": ("light", "Vodič · CSS", "Što je CSS?", "Boje, fontovi, raspored i prilagodba mobitelu.", "🎨", None, "ring-bl"),
    "vodic-kako-isplanirati-web-stranicu": ("red", "Web stranice", "Kako isplanirati web stranicu", "Vodič u 6 koraka.", "🗺️", "od 100 €", "dot-tr"),
    "vodic-kako-pokrenuti-web-trgovinu": ("dark", "Web trgovine", "Kako pokrenuti web trgovinu", "Proizvodi, plaćanje, dostava i pravila.", "🛍️", "od 500 €", "ring-tr"),
    "shopify-ili-woocommerce": ("light", "Web trgovine", "Shopify ili WooCommerce?", "Troškovi, održavanje i plaćanje u Hrvatskoj.", "🛒", None, "ring-bl"),
    "koliko-traje-izrada-web-stranice": ("dark", "Kako radimo", "Koliko traje izrada web stranice?", "Što usporava izradu i kako je ubrzati.", "⏳", None, "dot-tr"),
    "kako-odabrati-tko-ce-izraditi-web-stranicu": ("red", "Web stranice", "Tko će vam izraditi web stranicu?", "8 pitanja prije nego što prihvatite ponudu.", "🤝", None, "ring-br"),
    "troskovi-web-stranice-nakon-izrade": ("light", "Cijene", "Koliko košta stranica nakon izrade?", "Domena, hosting i održavanje.", "📅", None, "dot-br"),
}


def main():
    os.makedirs(OUT, exist_ok=True)
    articles = json.load(open(os.path.join(ROOT, "content/blog.hr.json"), encoding="utf-8"))
    for a in articles:
        slug, day = a["slug"], a["date"][8:10]
        spec = GUIDES.get(slug) or FB_POSTS.get(day)
        if not spec:
            raise SystemExit(f"No image spec for {slug}")
        render(slug, spec).save(os.path.join(OUT, f"{slug}.png"), optimize=True)
    print(f"Wrote {len(articles)} images to {OUT}")


if __name__ == "__main__":
    main()
