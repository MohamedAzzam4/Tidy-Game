import math, random
from PIL import Image, ImageDraw, ImageFilter

OUT = "fp/tex/"

def hexc(s):
    s = s.lstrip("#")
    return tuple(int(s[i:i+2], 16) for i in (0, 2, 4))

def grain(img, amount=4, seed=1):
    rnd = random.Random(seed)
    px = img.load()
    for y in range(img.height):
        for x in range(img.width):
            v = rnd.randint(-amount, amount)
            r, g, b, a = px[x, y]
            px[x, y] = (max(0, min(255, r+v)), max(0, min(255, g+v)), max(0, min(255, b+v)), a)
    return img

# ---------------------------------------------------------------- sky
W, H = 512, 512
top = hexc("#FFE8B3")
bot = hexc("#F7B267")
img = Image.new("RGBA", (W, H), (255, 255, 255, 255))
d = ImageDraw.Draw(img)
for y in range(H):
    t = y / (H - 1)
    # ease so the gold holds across the upper half and the apricot arrives low
    tt = t ** 1.35
    c = tuple(round(top[i] + (bot[i] - top[i]) * tt) for i in range(3))
    d.line([(0, y), (W, y)], fill=c + (255,))
# soft low sun glow, warm and wide
glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
cx, cy, rad = int(W * 0.70), int(H * 0.60), int(H * 0.30)
for i in range(rad, 0, -2):
    a = int(52 * (1 - i / rad) ** 1.6)
    gd.ellipse([cx-i, cy-int(i*0.86), cx+i, cy+int(i*0.86)], fill=hexc("#FFF0C8") + (a,))
img = Image.alpha_composite(img, glow.filter(ImageFilter.GaussianBlur(12)))

# hazy warm-brown skyline: rooftops and trees, low contrast against the glow
sil = Image.new("RGBA", (W, H), (0, 0, 0, 0))
sd = ImageDraw.Draw(sil)
rnd = random.Random(7)
base = int(H * 0.74)
far = hexc("#C98F5E")
near = hexc("#B57A4A")
x = -10
while x < W + 10:
    w = rnd.randint(38, 96)
    h = rnd.randint(30, 96)
    sd.rectangle([x, base - h, x + w, H], fill=far + (150,))
    if rnd.random() < 0.5:
        sd.rectangle([x + w//3, base - h - rnd.randint(8, 22), x + w//3 + 10, base - h], fill=far + (140,))
    x += w + rnd.randint(4, 18)
for i in range(9):
    tx = rnd.randint(0, W)
    th = rnd.randint(40, 78)
    sd.ellipse([tx-34, base-th-18, tx+34, base-th+26], fill=near + (160,))
    sd.rectangle([tx-4, base-th, tx+4, H], fill=near + (160,))
img = Image.alpha_composite(img, sil.filter(ImageFilter.GaussianBlur(1.4)))
img.convert("RGB").save(OUT + "sky.png")

# ---------------------------------------------------------------- cassette side
# near-white base so the per-tape colour shows; dark brown bands separate tapes
SW = 128
side = Image.new("RGBA", (SW, SW), (250, 249, 246, 255))
d = ImageDraw.Draw(side)
edge = hexc("#4a3122")
for y in range(SW):
    t = y / (SW - 1)
    shade = 246 + round(8 * math.sin(t * math.pi))
    d.line([(0, y), (SW, y)], fill=(shade, shade, shade - 2, 255))
# separators: thick dark band on the bottom of each tape, thin on the top
d.rectangle([0, SW - 15, SW, SW - 1], fill=edge + (255,))
d.rectangle([0, SW - 15, SW, SW - 10], fill=hexc("#3a251a") + (255,))
d.rectangle([0, 0, SW, 5], fill=edge + (255,))
d.rectangle([0, 5, SW, 7], fill=hexc("#6b4a30") + (200,))
# a slim recessed label window on the side, kept small so the colour dominates
d.rounded_rectangle([18, 26, SW - 18, SW - 40], radius=6, fill=hexc("#efe6cf") + (255,),
                    outline=hexc("#4a3122") + (190,), width=2)
for i in range(3):
    yy = 34 + i * 12
    d.line([(26, yy), (SW - 26 - i * 14, yy)], fill=hexc("#7a5a3c") + (120,), width=2)
grain(side, 3, 31).save(OUT + "cassette_side.png")

# ---------------------------------------------------------------- cassette face
# the cream label is much smaller now: the shell colour reads around it
S, SH = 512, 326
face = Image.new("RGBA", (S, SH), (0, 0, 0, 0))
d = ImageDraw.Draw(face)
d.rounded_rectangle([46, 40, S-46, SH-36], radius=18, fill=(0, 0, 0, 0),
                    outline=hexc("#3a251a") + (255,), width=7)
# top header strip stays dark brown, full width
d.rounded_rectangle([46, 40, S-46, 74], radius=14, fill=hexc("#4a3122") + (235,))
d.rectangle([46, 62, S-46, 74], fill=hexc("#4a3122") + (235,))
# small label: only the middle third, so the tape colour shows at both ends
d.rounded_rectangle([150, 92, S-150, 196], radius=10, fill=hexc("#f0e6cf") + (255,),
                    outline=hexc("#4a3122") + (255,), width=4)
for i in range(3):
    y = 112 + i * 22
    d.line([(168, y), (S-168 - i * 26, y)], fill=hexc("#8a6a4a") + (170,), width=3)
# spool window
d.rounded_rectangle([186, 208, S-186, SH-44], radius=12, fill=hexc("#2f2118") + (255,),
                    outline=hexc("#5a4436") + (255,), width=3)
for cx in (232, S-232):
    cy = 254
    d.ellipse([cx-26, cy-26, cx+26, cy+26], fill=hexc("#4a382c") + (255,), outline=hexc("#a89478") + (255,), width=3)
    d.ellipse([cx-10, cy-10, cx+10, cy+10], fill=hexc("#f2e8d0") + (255,))
    for k in range(6):
        a = k * math.pi / 3
        d.line([(cx+math.cos(a)*11, cy+math.sin(a)*11), (cx+math.cos(a)*23, cy+math.sin(a)*23)],
               fill=hexc("#a89478") + (255,), width=2)
for (sx, sy) in ((46, 42), (S-46, 42), (46, SH-40), (S-46, SH-40)):
    d.ellipse([sx-8, sy-8, sx+8, sy+8], fill=hexc("#b9ad95") + (255,), outline=hexc("#5a3a24") + (255,), width=3)
face.filter(ImageFilter.SMOOTH).save(OUT + "cassette_face.png")
print("textures written")
