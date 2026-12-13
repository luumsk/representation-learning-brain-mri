"""Export Chapter 1 data for the project page.

Reads the frozen embeddings and leave-one-dataset-out (LODO) predictions of
brainfm-profiler (read only) and writes static/data/ch1.json:
  - a 2-D UMAP of each representation (standardise -> PCA 100 -> UMAP),
    for a per-dataset subsample of the scans;
  - the LODO sequence prediction of every subsampled scan, before and after
    each post-hoc removal method;
  - per held-out dataset balanced accuracy (all scans) for every condition;
  - sequence-direction consistency vs held-out transfer.
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.decomposition import PCA
from sklearn.metrics import balanced_accuracy_score
from sklearn.preprocessing import StandardScaler
import umap

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else
           "/Volumes/KHUE1TB/projects/brainfm-profiler/representation_utility")
OUT = Path(__file__).resolve().parents[1] / "static" / "data"
OUT.mkdir(parents=True, exist_ok=True)

REPS = [  # key, display name, group
    ("handcrafted", "Handcrafted", "Baseline"),
    ("untrained", "Untrained CNN", "Baseline"),
    ("medical", "MedicalNet", "Baseline"),
    ("selfsup", "SwinUNETR", "Baseline"),
    ("brainiac", "BrainIAC", "Brain FM"),
    ("brainfm", "BrainFM", "Brain FM"),
    ("3dino", "3DINO", "Broad FM"),
    ("sammed3d", "SAM-Med3D", "Broad FM"),
]
SEQS = ["T1", "T1c", "T2", "FLAIR"]
METHODS = ["none", "INLP", "LEACE", "CORAL", "Adversarial"]
PER_DATASET = 100
rng = np.random.default_rng(0)

base = pd.read_parquet(SRC / "outputs" / "emb_untrained.parquet",
                       columns=["image_id", "dataset", "domain", "patient", "modality"])
base = base[base.modality.isin(SEQS)].reset_index(drop=True)  # PD excluded, as in the chapter

# Subsample: up to PER_DATASET scans per dataset, whole patients first come
keep = []
for ds, g in base.groupby("dataset", sort=True):
    pats = np.array(g.patient.unique(), dtype=object)
    rng.shuffle(pats)
    chosen = []
    for p in pats:
        chosen.extend(g.index[g.patient == p].tolist())
        if len(chosen) >= PER_DATASET:
            break
    keep.extend(chosen[:PER_DATASET])
sub = base.loc[sorted(keep)].reset_index(drop=True)
datasets = sorted(base.dataset.unique())
ds_idx = {d: i for i, d in enumerate(datasets)}
seq_idx = {s: i for i, s in enumerate(SEQS)}
domains = {d: base[base.dataset == d].domain.iloc[0] for d in datasets}

points = {
    "image_id": sub.image_id.tolist(),
    "dataset": [ds_idx[d] for d in sub.dataset],
    "sequence": [seq_idx[s] for s in sub.modality],
}

reps_out = {}
for key, name, group in REPS:
    emb = pd.read_parquet(SRC / "outputs" / f"emb_{key}.parquet")
    emb = emb[emb.modality.isin(SEQS)].set_index("image_id")
    meta = {"dataset", "domain", "patient", "modality"}
    X = emb[[c for c in emb.columns if c not in meta]].to_numpy(np.float32)
    X = StandardScaler().fit_transform(X)
    if X.shape[1] > 100:
        X = PCA(100, random_state=0).fit_transform(X)
    Y = umap.UMAP(n_neighbors=30, min_dist=0.25, random_state=0).fit_transform(X)
    lo, hi = np.percentile(Y, 0.5, axis=0), np.percentile(Y, 99.5, axis=0)
    Y = np.clip((Y - lo) / (hi - lo), -0.02, 1.02)  # a few outliers sit at the edge
    pos = pd.DataFrame(Y, index=emb.index).loc[sub.image_id].to_numpy()

    pr = pd.read_parquet(SRC / "outputs" / f"removal_lodo_predictions_{key}.parquet")
    preds, bacc = {}, {}
    for m in METHODS:
        cond = "before" if m == "none" else "after"
        p = pr[(pr.method == m) & (pr.condition == cond)].set_index("image_id")
        preds[m] = "".join(str(seq_idx.get(p.pred.get(i), 9)) for i in sub.image_id)
        per = {}
        for ds, g in p.groupby("dataset"):
            if g.true.nunique() > 1:
                per[ds] = round(balanced_accuracy_score(g.true, g.pred), 3)
            else:
                per[ds] = round(float((g.true == g.pred).mean()), 3)
        bacc[m] = per
    reps_out[key] = {
        "name": name, "group": group,
        "xy": [[round(float(a), 4), round(float(b), 4)] for a, b in pos],
        "pred": preds, "bacc": bacc,
    }
    print(key, "done", flush=True)

# Multi-sequence held-out datasets (balanced accuracy is the primary metric there)
multi = sorted(d for d, g in base.groupby("dataset") if g.modality.nunique() > 1)

cons = pd.read_csv(SRC / "results" / "tables" / "sequence_consistency.csv")
cons = cons[cons.representation.isin([k for k, _, _ in REPS])]
consistency = [
    {"rep": r.representation, "dataset": r.dataset,
     "consistency": round(r.consistency, 3), "transfer": round(r.before, 3)}
    for r in cons.itertuples()
]

json.dump({
    "datasets": datasets, "domains": domains, "sequences": SEQS,
    "multi": multi, "methods": METHODS, "points": points,
    "reps": reps_out, "consistency": consistency,
}, open(OUT / "ch1.json", "w"), separators=(",", ":"))
sub[["image_id", "dataset", "modality"]].to_csv(OUT / "ch1_subsample.csv", index=False)
print("wrote", OUT / "ch1.json", len(sub), "points")
