import math, random
from PIL import Image, ImageDraw, ImageFilter, ImageChops

OUT = "/tmp/Tidy-Game/godot/fp/tex/"
random.seed(7)

def noise_layer(w, h, scale=1.0, seed=0):
    rnd = random.Random(seed)
    small = Image.new("L", (max(2,int(w/scale)), max(2,int(h/scale))))
    px = small.load()
    for y in range(small.height):
        for x in range(small.width):
            px[x, y] = rnd.randint(0, 255)
    return small.resize((w, h), Image.BICUBIC)

def grain_overlay(w, h, seed=0, amount=10):
    n = noise_layer(w, h, 1.0, seed)
    return n.point(lambda v: int(128 + (v-128)*amount/100))

def finish(img, grain=6, seed=1):
    n = grain_overlay(img.width, img.height, 1.0, seed)
    px = img.load(); nx = n.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            d = (nx[x, y]-128)*grain//100
            px[x, y] = (max(0,min(255,r+d)), max(0,min(255,g+d)), max(0,min(255,b+d)), a)
    return img

def hexc(s):
    s = s.lstrip("#")
    return (int(s[0:2],16), int(s[2:4],16), int(s[4:6],16))

# ---------------- wood floor / furniture ----------------
def wood(w, h, base, dark, light, plank_h, seed, seam=3, butt=520, grain_amt=1.0):
    img = Image.new("RGBA", (w, h), base + (255,))
    d = ImageDraw.Draw(img)
    rows = h // plank_h
    for r in range(rows):
        y0 = r*plank_h
        tone = random.Random(seed*97 + r).randint(-9, 9)
        col = tuple(max(0,min(255, c + tone)) for c in base)
        d.rectangle([0, y0, w, y0+plank_h-1], fill=col + (255,))
        # grain lines
        g = random.Random(seed*31 + r)
        for i in range(int(18*grain_amt)):
            gy = y0 + g.randint(2, plank_h-3)
            amp = g.uniform(0.6, 2.4)
            freq = g.uniform(0.004, 0.016)
            ph = g.uniform(0, 6.28)
            shade = g.choice([dark, light, dark])
            alpha = g.randint(10, 26)
            pts = [(x, gy + math.sin(x*freq + ph)*amp) for x in range(0, w, 8)]
            if len(pts) > 1:
                d.line(pts, fill=shade + (alpha,), width=g.choice([1,1,2]), joint="curve")
        # knots
        if g.random() < 0.45:
            kx = g.randint(60, w-60); ky = y0 + g.randint(14, plank_h-14)
            for rad, a in ((13, 30), (8, 46), (4, 70)):
                d.ellipse([kx-rad, ky-rad*0.55, kx+rad, ky+rad*0.55], outline=dark + (a,), width=2)
        # butt joints
        bx = g.randint(120, max(140, w-120))
        d.line([(bx, y0+1), (bx, y0+plank_h-2)], fill=dark + (34,), width=2)
        # seams
        d.line([(0, y0), (w, y0)], fill=dark + (95,), width=seam)
        d.line([(0, y0+1), (w, y0+1)], fill=light + (26,), width=1)
    return finish(img, 7, seed)

floor = wood(1024, 1024, hexc("#a2653a"), hexc("#74472a"), hexc("#c0874f"), 128, 3)
floor.save(OUT+"wood_floor.png")
furn = wood(512, 512, hexc("#7d4626"), hexc("#452514"), hexc("#a06438"), 128, 11)
furn.save(OUT+"wood_furniture.png")
shelf = wood(512, 512, hexc("#5b3822"), hexc("#2f1c11"), hexc("#7a4d2e"), 170, 21)
shelf.save(OUT+"wood_shelf.png")

# ---------------- wall plaster ----------------
w_, h_ = 512, 512
img = Image.new("RGBA", (w_, h_), hexc("#b0805a") + (255,))
d = ImageDraw.Draw(img)
blob = noise_layer(w_, h_, 12, 5)
bx = blob.load(); px = img.load()
for y in range(h_):
    for x in range(w_):
        v = (bx[x, y]-128)
        r, g, b, a = px[x, y]
        px[x, y] = (max(0,min(255,r+v//14)), max(0,min(255,g+v//16)), max(0,min(255,b+v//18)), a)
finish(img, 9, 12).save(OUT+"wall.png")

# ---------------- cream paint (trim / ceiling) ----------------
img = Image.new("RGBA", (256, 256), hexc("#e8cfa6") + (255,))
finish(img, 8, 13).save(OUT+"cream.png")

# ---------------- cardboard ----------------
img = Image.new("RGBA", (512, 512), hexc("#c08a4e") + (255,))
d = ImageDraw.Draw(img)
for y in range(0, 512, 16):
    d.line([(0, y), (512, y)], fill=hexc("#a9713a") + (70,), width=3)
    d.line([(0, y+7), (512, y+7)], fill=hexc("#d19a5c") + (40,), width=1)
finish(img, 10, 14).save(OUT+"cardboard.png")

# ---------------- label paper ----------------
img = Image.new("RGBA", (256, 256), hexc("#f2e3c0") + (255,))
finish(img, 6, 15).save(OUT+"paper.png")

# ---------------- cassette top face (with alpha) ----------------
S, SH = 512, 326
face = Image.new("RGBA", (S, SH), (0,0,0,0))
d = ImageDraw.Draw(face)
d.rounded_rectangle([46, 40, S-46, SH-36], radius=18, fill=hexc("#e3d0a6")+(255,), outline=hexc("#4a3122")+(255,), width=5)
d.rounded_rectangle([46, 40, S-46, 76], radius=14, fill=hexc("#6b4a30")+(255,))
d.rectangle([46, 64, S-46, 76], fill=hexc("#6b4a30")+(255,))
for i, y in enumerate(range(96, 150, 20)):
    d.line([(56, y), (S-56-((i*57) % 120), y+2)], fill=hexc("#4a3527")+(150,), width=3)
d.rounded_rectangle([168, 146, S-168, SH-38], radius=14, fill=hexc("#3a2a20")+(255,), outline=hexc("#5a4436")+(255,), width=3)
for cx in (212, S-212):
    cy = 236
    d.ellipse([cx-36, cy-36, cx+36, cy+36], fill=hexc("#4a382c")+(255,), outline=hexc("#a89478")+(255,), width=4)
    d.ellipse([cx-15, cy-15, cx+15, cy+15], fill=hexc("#f2e8d0")+(255,))
    for k in range(6):
        a = k*math.pi/3
        d.line([(cx+math.cos(a)*16, cy+math.sin(a)*16), (cx+math.cos(a)*32, cy+math.sin(a)*32)], fill=hexc("#a89478")+(255,), width=3)
for (sx, sy) in ((46, 42), (S-46, 42), (46, SH-40), (S-46, SH-40)):
    d.ellipse([sx-8, sy-8, sx+8, sy+8], fill=hexc("#b9ad95")+(255,), outline=hexc("#5a3a24")+(255,), width=3)
    d.line([(sx-4, sy), (sx+4, sy)], fill=hexc("#5a3a24")+(255,), width=2)
    d.line([(sx, sy-4), (sx, sy+4)], fill=hexc("#5a3a24")+(255,), width=2)
face.filter(ImageFilter.SMOOTH).save(OUT+"cassette_face.png")

# ---------------- cutting mat ----------------
img = Image.new("RGBA", (512, 512), hexc("#3d5a48") + (255,))
d = ImageDraw.Draw(img)
for i in range(0, 512, 32):
    d.line([(i,0),(i,512)], fill=hexc("#54735d")+(120,), width=2)
    d.line([(0,i),(512,i)], fill=hexc("#54735d")+(120,), width=2)
finish(img, 6, 16).save(OUT+"mat.png")

# ---------------- posters ----------------
def poster(name, bg, ink, accent, title):
    W, H = 384, 512
    im = Image.new("RGBA", (W, H), bg+(255,))
    d = ImageDraw.Draw(im)
    d.rectangle([14,14,W-14,H-14], outline=ink+(255,), width=8)
    d.ellipse([W//2-92, 120, W//2+92, 304], fill=accent+(255,), outline=ink+(255,), width=7)
    d.ellipse([W//2-26, 186, W//2+26, 238], fill=bg+(255,), outline=ink+(255,), width=5)
    d.rectangle([44, 340, W-44, 360], fill=ink+(255,))
    d.rectangle([44, 378, W-90, 396], fill=ink+(200,))
    d.text((44, 420), title, fill=ink+(255,))
    finish(im, 8, 17).save(OUT+name)

poster("poster_a.png", hexc("#e9c98d"), hexc("#4a3222"), hexc("#d2653f"), "BOOMBOX")
poster("poster_b.png", hexc("#d9b787"), hexc("#4a3222"), hexc("#5c8f8a"), "VOL. 03")
poster("poster_c.png", hexc("#c9a97e"), hexc("#4a3222"), hexc("#b5493f"), "MIX TAPE")

print("textures written")
