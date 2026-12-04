"""Gera a camada oficial da moldura a partir da arte aprovada (Moldura_1_gorro.png).

- Janela da fotografia: transparente (retângulo x=67,y=253,w=946,h=643, cantos internos ~13px).
- Remove "Eu faço parte" e aplica "FAÇO PARTE DESSA HISTÓRIA" na mesma tipografia/cor.
- Remove a marca GSA (não pode aparecer na moldura dos convidados).
Nada mais na composição é alterado.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

SRC, OUT, FONT = sys.argv[1], sys.argv[2], sys.argv[3]
WIN = (67, 253, 946, 643)  # x, y, w, h
RADIUS = 13

im = Image.open(SRC).convert("RGB")
a = np.array(im).astype(np.float64)
H, W, _ = a.shape
assert (W, H) == (1080, 1350)
rng = np.random.default_rng(7)


def fill_smooth(x0, y0, x1, y1, ring=10, skip=None):
    """Preenche a caixa com um polinômio quadrático ajustado ao fundo creme ao redor."""
    xs, ys, vals = [], [], []
    for y in range(y0 - ring, y1 + ring):
        for x in range(x0 - ring, x1 + ring):
            if x0 <= x < x1 and y0 <= y < y1:
                continue
            if skip and skip(x, y):
                continue
            p = a[y, x]
            if p.sum() > 600 and (p.max() - p.min()) < 80:  # apenas creme
                xs.append(x); ys.append(y); vals.append(p)
    xs, ys, vals = np.array(xs, float), np.array(ys, float), np.array(vals)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    def basis(X, Y):
        X = (X - cx) / 100; Y = (Y - cy) / 100
        return np.stack([np.ones_like(X), X, Y, X * X, Y * Y, X * Y], -1)
    coef, *_ = np.linalg.lstsq(basis(xs, ys), vals, rcond=None)
    resid = vals - basis(xs, ys) @ coef
    noise_sd = resid.std(0)
    Y, X = np.mgrid[y0:y1, x0:x1].astype(float)
    fit = basis(X, Y) @ coef
    fit += rng.normal(0, 1, fit.shape) * noise_sd * 0.6
    # suaviza a transição com o original nas bordas da caixa (sem emendas visíveis)
    feather = 8
    dx = np.minimum(X - x0, x1 - 1 - X); dy = np.minimum(Y - y0, y1 - 1 - Y)
    w = np.clip(np.minimum(dx, dy) / feather, 0, 1)[..., None]
    return w * fit + (1 - w) * a[y0:y1, x0:x1]


def vfill(x0, x1, y0, y1, coons=True):
    """Interpolação transfinita (Coons) a partir das quatro bordas de fundo creme."""
    T = a[y0 - 3:y0, x0:x1].mean(0)          # (w,3)
    B = a[y1:y1 + 3, x0:x1].mean(0)
    L = a[y0:y1, x0 - 3:x0].mean(1)          # (h,3)
    R = a[y0:y1, x1:x1 + 3].mean(1)
    h, w = y1 - y0, x1 - x0
    v = ((np.arange(h) + 0.5) / h)[:, None, None]
    u = ((np.arange(w) + 0.5) / w)[None, :, None]
    c00, c10 = a[y0 - 1, x0 - 1], a[y0 - 1, x1]
    c01, c11 = a[y1, x0 - 1], a[y1, x1]
    fill = ((1 - v) * T[None] + v * B[None] + (1 - u) * L[:, None] + u * R[:, None]
            - ((1 - u) * (1 - v) * c00 + u * (1 - v) * c10 + (1 - u) * v * c01 + u * v * c11))
    if not coons:  # somente vertical (usado perto da estrela dourada)
        fill = (1 - v) * T[None] + v * B[None]
    fill += rng.normal(0, 1.1, fill.shape)
    a[y0:y1, x0:x1] = fill


# 1) Remove "Eu faço parte"
vfill(300, 785, 940, 1062)

# 2) Remove GSA (sem tocar a estrela dourada no canto)
vfill(880, 1013, 1260, 1316, coons=False)
vfill(1013, 1037, 1260, 1291, coons=False)

base = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).convert("RGBA")

# 3) Frase obrigatória, mesma família tipográfica e cor da arte aprovada
green = (24, 52, 33, 255)
text = "FAÇO PARTE DESSA HISTÓRIA"
size = 64
font = ImageFont.truetype(FONT, size)
font.set_variation_by_name("SemiBold Italic")
d = ImageDraw.Draw(base)
while d.textlength(text, font=font) > 760:
    size -= 1
    font = ImageFont.truetype(FONT, size); font.set_variation_by_name("SemiBold Italic")
tw = d.textlength(text, font=font)
bbox = d.textbbox((0, 0), text, font=font)
th = bbox[3] - bbox[1]
cx_center = 540
y_center = 1012
d.text((cx_center - tw / 2, y_center - th / 2 - bbox[1]), text, font=font, fill=green)

# 4) Janela transparente
scale = 4
mask = Image.new("L", (W * scale, H * scale), 255)
md = ImageDraw.Draw(mask)
x, y, w, h = WIN
md.rounded_rectangle([(x - 1) * scale, (y - 1) * scale, (x + w + 1) * scale - 1, (y + h + 1) * scale - 1],
                     radius=(RADIUS + 1) * scale, fill=0)
mask = mask.resize((W, H), Image.LANCZOS)
base.putalpha(mask)
base.save(OUT, optimize=True)
print("ok", OUT, "font", size)
