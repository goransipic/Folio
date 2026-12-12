"""Render one 1080x1080 image per Folio Dizajn Facebook post.

Run with a Python that has Pillow, e.g. Xcode's:
    /usr/bin/python3 scripts/facebook/make_images.py
Writes scripts/facebook/images/post-<day>.png for every entry in POSTS,
plus scripts/facebook/images/_preview.png (a contact sheet for review).
"""
import os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "images")
W = H = 1080
RED = (234, 17, 12)
INK = (20, 20, 20)
PAPER = (246, 244, 241)
WHITE = (255, 255, 255)
AVENIR = "/System/Library/Fonts/Avenir Next.ttc"
EMOJI = "/System/Library/Fonts/Apple Color Emoji.ttc"
BOLD, DEMI, MEDIUM, HEAVY = 0, 2, 5, 8

THEMES = {
    "dark":  dict(bg=INK,   fg=WHITE, accent=RED,   sub=(190, 190, 190), dot=RED,   pill_bg=RED,   pill_fg=WHITE),
    "light": dict(bg=PAPER, fg=INK,   accent=RED,   sub=(95, 95, 95),    dot=RED,   pill_bg=INK,   pill_fg=WHITE),
    "red":   dict(bg=RED,   fg=WHITE, accent=WHITE, sub=(255, 215, 210), dot=WHITE, pill_bg=WHITE, pill_fg=RED),
}

# day -> (theme, kicker, headline, subline, emoji, pill, decoration)
POSTS = {
    "15": ("dark",  "Web stranice",   "Moderna web stranica po vašoj mjeri", "Prilagođena mobitelu, tabletu i računalu.", "💻", "od 100 €", "ring-tr"),
    "17": ("light", "Web trgovine",   "Prodajte online, jednostavno", "Katalog proizvoda, košarica i online plaćanje.", "🛒", "od 500 €", "dot-bl"),
    "19": ("red",   "SEO i dizajn",   "Budite vidljivi i prepoznatljivi", "SEO optimizacija i grafički dizajn.", "🎯", "od 100 €", "ring-br"),
    "14": ("light", "Web stranice",   "Kupci vas traže na internetu", "Hoće li vas pronaći – ili konkurenciju?", "🔎", "od 100 €", "ring-tr"),
    "16": ("dark",  "SEO",            "Što je zapravo SEO?", "Stranica koju Google lako pronađe i razumije.", "📈", "od 100 €", "dot-tr"),
    "18": ("red",   "Web trgovine",   "Otvoreno 0–24, 7 dana u tjednu", "Kupci naručuju i kad vi spavate.", "🛍️", "od 500 €", "ring-bl"),
    "20": ("dark",  "Responzivni dizajn", "Kako vaša stranica izgleda na mobitelu?", "Čitljivo, brzo i lako za korištenje.", "📱", None, "ring-br"),
    "21": ("light", "Grafički dizajn", "Prepoznaju li vas na prvi pogled?", "Logo, boje i stil koji grade povjerenje.", "🎨", "od 100 €", "dot-br"),
    "22": ("red",   "Kako radimo",    "Analiza, dizajn, pokretanje", "Tri koraka do vaše nove web stranice.", "🛠️", None, "ring-tr"),
    "23": ("dark",  "Cijene",         "Koliko košta web stranica?", "Web stranice od 100 €, web trgovine od 500 €.", "💶", "ponuda besplatna", "dot-bl"),
    "24": ("red",   "Sretan Badnjak", "Mirne i blagdanske dane želi vam Folio", "Hvala na svim idejama i projektima ove godine.", "🎄", None, "snow"),
    "25": ("dark",  "Sretan Božić",   "Mir, radost i lijepi trenuci", "Folio – kreativna agencija", "🎁", None, "snow"),
    "26": ("light", "SEO savjet",     "Svaka stranica – svoj naslov i opis", "Upravo njih Google prikazuje u rezultatima.", "💡", "od 100 €", "ring-bl"),
    "27": ("dark",  "Web trgovine",   "Planirate web trgovinu u 2027.?", "Fotografije, opisi, cijene, dostava i plaćanje.", "📦", "od 500 €", "ring-tr"),
    "28": ("red",   "Brzina stranice", "Spora stranica = izgubljeni posjetitelji", "Brza stranica – i za ljude i za Google.", "⏱️", None, "dot-tr"),
    "29": ("light", "Checklist",      "Što svaka dobra web stranica mora imati?", "Jasna ponuda, kontakt, mobitel, brzina, poziv na akciju.", "✅", None, "ring-br"),
    "30": ("dark",  "Nova godina, novi web", "Bolja online prisutnost u 2027.", "Web stranice · Web trgovine · SEO · Dizajn", "🚀", "ponuda besplatna", "dot-bl"),
    "31": ("red",   "Sretna Nova godina", "Sretna 2027.!", "Veselimo se novim projektima s vama.", "🥂", None, "snow"),
}


def font(size, face=BOLD):
    return ImageFont.truetype(AVENIR, size, index=face)


def wrap(draw, text, fnt, width):
    lines, line = [], ""
    for word in text.split():
        trial = (line + " " + word).strip()
        if draw.textlength(trial, font=fnt) <= width or not line:
            line = trial
        else:
            lines.append(line)
            line = word
    lines.append(line)
    return lines


def fit_headline(draw, text, width, max_lines=3):
    for size in range(104, 52, -4):
        f = font(size, HEAVY)
        lines = wrap(draw, text, f, width)
        if len(lines) <= max_lines and all(draw.textlength(l, font=f) <= width for l in lines):
            return f, lines
    f = font(56, HEAVY)
    return f, wrap(draw, text, f, width)


def emoji_image(ch, size):
    f = ImageFont.truetype(EMOJI, 160)
    im = Image.new("RGBA", (220, 220), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((110, 110), ch, font=f, embedded_color=True, anchor="mm")
    im = im.crop(im.getbbox())
    scale = size / max(im.size)
    return im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)


def decorate(img, kind, theme):
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    a = theme["accent"]
    soft = a + (46,)
    if kind.startswith("ring"):
        cx = W + 40 if kind.endswith("r") else -40
        cy = -40 if "-t" in kind else H + 40
        for r, w in ((420, 26), (300, 14)):
            d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=soft, width=w)
    elif kind.startswith("dot"):
        cx = W - 120 if kind.endswith("r") else 120
        cy = 150 if "-t" in kind else H - 150
        for i in range(6):
            for j in range(6):
                x = cx + (i - 2.5) * 34 * (1 if kind.endswith("r") else -1)
                y = cy + (j - 2.5) * 34
                d.ellipse((x - 5, y - 5, x + 5, y + 5), fill=soft)
    elif kind == "snow":
        import random
        rnd = random.Random(7)
        for _ in range(70):
            x, y, r = rnd.randrange(W), rnd.randrange(H), rnd.choice((3, 4, 6, 8))
            d.ellipse((x - r, y - r, x + r, y + r), fill=theme["fg"] + (70,))
    img.alpha_composite(layer)


def logo(draw, x, y, theme, size=64):
    f = font(size, DEMI)
    draw.text((x, y), "Folio", font=f, fill=theme["fg"], anchor="ls")
    w = draw.textlength("Folio", font=f)
    r = size * 0.11
    draw.ellipse((x + w + 6, y - 2 * r, x + w + 6 + 2 * r, y), fill=theme["dot"])


def render(day, spec):
    theme_name, kicker, headline, sub, emo, pill, deco = spec
    t = THEMES[theme_name]
    img = Image.new("RGBA", (W, H), t["bg"] + (255,))
    decorate(img, deco, t)
    d = ImageDraw.Draw(img)
    M = 90

    logo(d, M, 150, t)

    # kicker with a short accent bar
    y = 330
    d.rectangle((M, y - 4, M + 56, y + 4), fill=t["accent"])
    d.text((M + 76, y), kicker.upper(), font=font(34, BOLD), fill=t["accent"], anchor="lm")

    # headline
    f, lines = fit_headline(d, headline, W - 2 * M)
    y += 60
    lh = int(f.size * 1.12)
    for line in lines:
        d.text((M, y), line, font=f, fill=t["fg"], anchor="la")
        y += lh

    # subline
    y += 26
    for line in wrap(d, sub, font(40, MEDIUM), W - 2 * M - 260):
        d.text((M, y), line, font=font(40, MEDIUM), fill=t["sub"], anchor="la")
        y += 54

    # emoji, bottom right
    e = emoji_image(emo, 230)
    img.alpha_composite(e, (W - M - e.width, H - 130 - e.height))

    # footer: url + optional price pill
    d.text((M, H - 80), "folio-dizajn.hr", font=font(38, DEMI), fill=t["fg"], anchor="ls")
    if pill:
        pf = font(36, BOLD)
        pw = d.textlength(pill, font=pf) + 64
        x1, y1 = W - M, H - 72
        d.rounded_rectangle((x1 - pw, y1 - 70, x1, y1), radius=35, fill=t["pill_bg"])
        d.text((x1 - pw / 2, y1 - 35), pill, font=pf, fill=t["pill_fg"], anchor="mm")
    return img.convert("RGB")


def main():
    os.makedirs(OUT, exist_ok=True)
    days = sorted(POSTS, key=int)
    thumbs = []
    for day in days:
        im = render(day, POSTS[day])
        im.save(os.path.join(OUT, f"post-{day}.png"), optimize=True)
        thumbs.append((day, im.resize((270, 270), Image.LANCZOS)))
    cols = 6
    rows = (len(thumbs) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * 290 + 20, rows * 320 + 20), (255, 255, 255))
    sd = ImageDraw.Draw(sheet)
    for i, (day, th) in enumerate(thumbs):
        x, y = 20 + (i % cols) * 290, 20 + (i // cols) * 320
        sheet.paste(th, (x, y))
        sd.text((x, y + 278), f"{day}. 12.", font=font(24, DEMI), fill=INK)
    sheet.save(os.path.join(OUT, "_preview.png"))
    print(f"Wrote {len(thumbs)} images and _preview.png to {OUT}")


if __name__ == "__main__":
    main()
