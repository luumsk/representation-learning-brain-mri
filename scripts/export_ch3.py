"""Export Chapter 3 (CATMIL) data for the project page.

Reads the lesion and operating-curve tables of SmallLesionMRI (read only) and
writes static/data/ch3.json:
  - grid: recall, small-lesion recall, precision, F1 for every probability
    threshold t and minimum component size s (per case, then per fold model,
    as in the dissertation; (t, s) = (0.5, 1) reproduces its tables);
  - bysize: share of test lesions detected per size bin at each (t, s),
    mean over the five fold models;
  - silent: share of lesions per size bin with no response (max p < 0.1).
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "/Volumes/KHUE1TB/projects/SmallLesionMRI/results")
OUT = Path(__file__).resolve().parents[1] / "static" / "data"

MODELS = ["CATMIL", "CCDiceCE", "Tversky", "FocalTversky", "DiceCE"]
DATASETS = ["MSLesSeg", "3D-MR-MS"]
THRESHOLDS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]
MIN_SIZES = [1, 2, 3, 4, 5, 7, 10, 15, 20, 30, 50, 60, 85, 100, 170]
BINS = [(1, 10), (11, 25), (26, 50), (51, 100), (101, 150), (151, 500), (501, 10**9)]
BIN_LABELS = ["1–10", "11–25", "26–50", "51–100", "101–150", "151–500", ">500"]

les = pd.read_csv(SRC / "lesion_tables" / "lesions.csv")
grid = pd.read_csv(SRC / "operating_curves" / "operating_grid.csv")

out = {"models": MODELS, "datasets": DATASETS, "t": THRESHOLDS, "s": MIN_SIZES,
       "bins": BIN_LABELS, "grid": {}, "bysize": {}, "silent": {}, "nles": {}}

for ds in DATASETS:
    out["grid"][ds], out["bysize"][ds], out["silent"][ds] = {}, {}, {}
    L = les[les.dataset == ds]
    b = np.full(len(L), -1)
    for i, (lo, hi) in enumerate(BINS):
        b[(L.size_vox >= lo).to_numpy() & (L.size_vox <= hi).to_numpy()] = i
    L = L.assign(bin=b)
    one = L[(L.model == MODELS[0]) & (L.fold == 0)]
    out["nles"][ds] = [int((one.bin == i).sum()) for i in range(len(BINS))]
    for m in MODELS:
        G = grid[(grid.dataset == ds) & (grid.model == m)]
        cell = {}
        for r in G.itertuples():
            cell[f"{r.t}_{r.s}"] = [round(r.recall, 4), round(r.small_recall, 4),
                                    round(r.precision, 4), round(r.f1, 4), round(r.n_pred, 1)]
        out["grid"][ds][m] = cell
        Lm = L[L.model == m]
        bys = {}
        for t in THRESHOLDS:
            hit = Lm[f"hit_size_t{t}"].to_numpy()
            for s in MIN_SIZES:
                det = pd.Series(hit >= s, index=Lm.index)
                v = det.groupby([Lm.fold, Lm.bin]).mean().groupby(level=1).mean()
                bys[f"{t}_{s}"] = [round(float(v.get(i, np.nan)), 3) for i in range(len(BINS))]
        out["bysize"][ds][m] = bys
        sil = (Lm.max_prob < 0.1).groupby([Lm.fold, Lm.bin]).mean().groupby(level=1).mean()
        out["silent"][ds][m] = [round(float(sil.get(i, np.nan)), 3) for i in range(len(BINS))]

json.dump(out, open(OUT / "ch3.json", "w"), separators=(",", ":"))
d = out["grid"]["MSLesSeg"]
print("check (0.5, 1) small recall CATMIL / DiceCE:", d["CATMIL"]["0.5_1"][1], d["DiceCE"]["0.5_1"][1])
print("silent MSLesSeg:", {m: out["silent"]["MSLesSeg"][m][:3] for m in MODELS})
