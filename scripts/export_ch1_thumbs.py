"""Build a sprite sheet of mid-axial thumbnails for the Chapter 1 scatter.

Order follows static/data/ch1_subsample.csv (written by export_ch1.py).
Output: static/img/ch1_thumbs.jpg, a grid of 64x64 tiles, 40 per row.
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import nibabel as nib
import numpy as np
import pandas as pd
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = Path(sys.argv[1] if len(sys.argv) > 1 else
           "/Volumes/KHUE1TB/projects/brainfm-profiler/representation_utility")
T, COLS = 64, 40


def thumb(path):
    try:
        img = nib.as_closest_canonical(nib.load(path))
        vol = np.asarray(img.dataobj, dtype=np.float32)
        if vol.ndim == 4:
            vol = vol[..., 0]
        sl = np.rot90(vol[:, :, vol.shape[2] // 2])
        sx, sy, _ = img.header.get_zooms()[:3]
        fg = sl[sl > 0]
        lo, hi = (np.percentile(fg, [1, 99.5]) if fg.size > 50 else (sl.min(), sl.max() + 1e-6))
        sl = np.clip((sl - lo) / (hi - lo + 1e-6), 0, 1)
        im = Image.fromarray((sl * 255).astype(np.uint8))
        # physical aspect, then pad to a square
        h, w = sl.shape
        im = im.resize((max(1, int(w * sx)), max(1, int(h * sy))))
        s = max(im.size)
        sq = Image.new("L", (s, s))
        sq.paste(im, ((s - im.size[0]) // 2, (s - im.size[1]) // 2))
        return np.asarray(sq.resize((T, T), Image.BILINEAR))
    except Exception as e:  # keep the grid aligned
        print("fail", path, e, flush=True)
        return np.zeros((T, T), np.uint8)


if __name__ == "__main__":
    sub = pd.read_csv(ROOT / "static" / "data" / "ch1_subsample.csv")
    idx = pd.read_parquet(SRC / "outputs" / "file_index.parquet").set_index("image_id")
    paths = idx.loc[sub.image_id, "path"].tolist()
    with ProcessPoolExecutor(6) as ex:
        tiles = list(ex.map(thumb, paths, chunksize=8))
    rows = (len(tiles) + COLS - 1) // COLS
    sheet = np.zeros((rows * T, COLS * T), np.uint8)
    for i, t in enumerate(tiles):
        r, c = divmod(i, COLS)
        sheet[r * T:(r + 1) * T, c * T:(c + 1) * T] = t
    out = ROOT / "static" / "img"
    out.mkdir(parents=True, exist_ok=True)
    Image.fromarray(sheet).save(out / "ch1_thumbs.jpg", quality=80)
    print("wrote", out / "ch1_thumbs.jpg", sheet.shape)
