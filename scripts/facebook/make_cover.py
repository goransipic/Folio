"""Render the Folio Dizajn Facebook Page cover photo, in the style of the posts.

Run with a Python that has Pillow, e.g. Xcode's:
    /usr/bin/python3 scripts/facebook/make_cover.py
Writes scripts/facebook/images/cover.png (1640x856).

Facebook shows the cover at about 2.63:1 on desktop (top and bottom cropped)
and 16:9 on phones (sides cropped), so everything important stays inside the
SAFE box in the middle. The profile picture overlaps the bottom left on
desktop, so that corner holds only decoration.
"""
import os
from PIL import Image, ImageDraw

from make_images import OUT, THEMES, DEMI, MEDIUM, BOLD, HEAVY, font, wrap, emoji_image, logo

W, H = 1640, 856
# Visible on both: desktop 1640x624 (centre band), phone 1522x856 (centre).
SAFE = ((W - 1522) // 2 + 40, (H - 624) // 2 + 30, W - (W - 1522) // 2 - 40, H - (H - 624) // 2 - 30)


def render():
    t = THEMES["dark"]
    img = Image.new("RGBA", (W, H), t["bg"] + (255,))

    # decoration: red rings top right, dot grid bottom left (behind the profile picture)
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    soft = t["accent"] + (46,)
    cx, cy = W + 60, -60
    for r, w in ((560, 30), (420, 16), (300, 10)):
        d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=soft, width=w)
    for i in range(7):
        for j in range(5):
            x, y = 70 + i * 34, H - 60 - j * 34
            d.ellipse((x - 5, y - 5, x + 5, y + 5), fill=soft)
    img.alpha_composite(layer)

    d = ImageDraw.Draw(img)
    x0, y0, x1, y1 = SAFE

    logo(d, x0, y0 + 60, t, size=72)

    y = y0 + 150
    d.rectangle((x0, y - 4, x0 + 56, y + 4), fill=t["accent"])
    d.text((x0 + 76, y), "KREATIVNA AGENCIJA", font=font(34, BOLD), fill=t["accent"], anchor="lm")

    hf = font(70, HEAVY)
    y += 46
    for line in ("Web stranice, web trgovine,", "SEO i grafički dizajn"):
        d.text((x0, y), line, font=hf, fill=t["fg"], anchor="la")
        y += int(hf.size * 1.12)

    y += 24
    sf = font(40, MEDIUM)
    for line in wrap(d, "Moderno, brzo i prilagođeno mobitelu. Ponuda je besplatna.", sf, 1000):
        d.text((x0, y), line, font=sf, fill=t["sub"], anchor="la")
        y += 54

    # right side: laptop and price pill
    ex = x1 - 40
    laptop = emoji_image("💻", 260)
    img.alpha_composite(laptop, (ex - laptop.width, y0 + 150))

    d = ImageDraw.Draw(img)
    pill = "od 100 €"
    pf = font(40, BOLD)
    pw = d.textlength(pill, font=pf) + 72
    px1, py1 = ex, y1 - 20
    d.rounded_rectangle((px1 - pw, py1 - 76, px1, py1), radius=38, fill=t["pill_bg"])
    d.text((px1 - pw / 2, py1 - 38), pill, font=pf, fill=t["pill_fg"], anchor="mm")
    d.text((px1 - pw - 40, py1 - 38), "folio-dizajn.hr", font=font(40, DEMI), fill=t["fg"], anchor="rm")
    return img.convert("RGB")


def preview(img):
    """Shows what desktop and phone actually display, for review."""
    desk = img.crop((0, (H - 624) // 2, W, (H + 624) // 2))
    phone = img.crop(((W - 1522) // 2, 0, (W + 1522) // 2, H))
    sheet = Image.new("RGB", (W, 624 + 40 + H), (255, 255, 255))
    sheet.paste(desk, (0, 0))
    sheet.paste(phone, ((W - 1522) // 2, 664))
    return sheet


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    im = render()
    im.save(os.path.join(OUT, "cover.png"), optimize=True)
    preview(im).save(os.path.join(OUT, "_cover_preview.png"), optimize=True)
    print("Wrote", os.path.join(OUT, "cover.png"))
