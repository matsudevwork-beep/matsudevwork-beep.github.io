#!/usr/bin/env python3
"""
おやつ の 絵 の シート（よこ に 4こ）を 切りわけて、背景 を とうめい に する（2026-12-12 代表）

つかいかた（app フォルダ で）：
  .venv/bin/python tools/cut_snack_sheet.py ../illustrations/bg/snack-sheet.png
  → kids-app/img/snack/{onigiri,gas,sun,donut}.webp（ながい 辺 240px）

しくみ：
  1. たて に みて 絵 が ない すきま で よこ に 4つ に わける（おひさま の ひかり・ドーナツ の きらきら は おなじ 組）
  3. ふち から つながった 背景 色 を とうめい に（ドーナツ は まんなか の あな も）
"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

NAMES = ["onigiri", "gas", "sun", "donut"]
OUT = os.path.join(os.path.dirname(__file__), "..", "kids-app", "img", "snack")
SIZE = 240
os.makedirs(OUT, exist_ok=True)
im = Image.open(sys.argv[1]).convert("RGB")
a = np.asarray(im).astype(int)
bg = np.median(np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]), axis=0)
fg = np.abs(a - bg).sum(axis=2) >= 45
col = fg.sum(axis=0) > 2
runs, x = [], 0
while x < len(col):
    if col[x]:
        x0 = x
        gap = 0
        while x < len(col) and gap < 25:
            gap = 0 if col[x] else gap + 1
            x += 1
        runs.append((x0, x - gap))
    else:
        x += 1
runs = [r for r in runs if r[1] - r[0] > 60]
assert len(runs) == len(NAMES), f"{len(runs)} こ みつかった {runs}"
objs = []
for x0, x1 in runs:
    rows = np.where(fg[:, x0:x1].sum(axis=1) > 0)[0]
    objs.append((slice(rows.min(), rows.max() + 1), slice(x0, x1)))
for name, (sy, sx) in zip(NAMES, objs):
    cell = im.crop((sx.start, sy.start, sx.stop, sy.stop))
    c = np.asarray(cell).astype(int)
    near = np.abs(c - bg).sum(axis=2) < 45
    m = Image.fromarray(np.pad(near, 2, constant_values=True).astype(np.uint8) * 255).copy()
    ImageDraw.floodfill(m, (0, 0), 128)
    if name == "donut":   # あな：まんなか ふきん の 背景 色 から ぬる
        h, w = near.shape
        ys, xs = np.where(near[h // 3: 2 * h // 3, w // 3: 2 * w // 3])
        if len(ys):
            k = np.argmin((ys - h // 6) ** 2 + (xs - w // 6) ** 2)
            seed = (int(xs[k] + w // 3 + 2), int(ys[k] + h // 3 + 2))
            ImageDraw.floodfill(m, seed, 128)
    outside = (np.asarray(m)[2:-2, 2:-2] == 128)
    alpha = Image.fromarray(np.where(outside, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
    rgba = cell.convert("RGBA"); rgba.putalpha(alpha)
    ys, xs = np.where(~outside)
    pad = 6
    rgba = rgba.crop((max(0, xs.min() - pad), max(0, ys.min() - pad), min(cell.width, xs.max() + pad + 1), min(cell.height, ys.max() + pad + 1)))
    k = SIZE / max(rgba.size)
    rgba = rgba.resize((round(rgba.width * k), round(rgba.height * k)), Image.LANCZOS)
    rgba.save(os.path.join(OUT, f"{name}.webp"), "WEBP", quality=90)
    print(name, rgba.size)
