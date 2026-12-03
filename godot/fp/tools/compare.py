import sys
from PIL import Image, ImageDraw
ref = Image.open("/downloads/image-4d9c4d35.jpg").convert("RGB")
shots = sys.argv[1:]
tiles = [(ref, "REFERENCE")]
for s in shots:
    tiles.append((Image.open(s).convert("RGB"), s.split("/")[-1]))
W, H = 760, 428
cols = len(tiles)
canvas = Image.new("RGB", (W * cols + 8 * (cols - 1), H + 26), (24, 16, 12))
d = ImageDraw.Draw(canvas)
for i, (im, name) in enumerate(tiles):
    im = im.resize((W, H), Image.LANCZOS)
    x = i * (W + 8)
    canvas.paste(im, (x, 22))
    d.text((x + 6, 6), name, fill=(235, 220, 200))
out = sys.argv[1].replace(".png", "_compare.png")
canvas.save(out)
print(out)
