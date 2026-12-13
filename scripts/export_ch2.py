"""Export the Chapter 2 case figure for the project page.

Reads one SBT test case, its tumour-core labels and the TverskyBCE predictions
(public BraTS-METS model as it is, trained from scratch on 26 SBT cases,
fine-tuned on them; read only) and writes static/img/ch2_case.png plus
static/data/ch2_case.json with the lesion counts of that slice.

Lesions follow the dissertation analysis: tumour-core (labels 1 + 3)
26-connected components of at least 20 mm3; a lesion is found if any
predicted voxel overlaps it; a spurious component overlaps no lesion.
"""
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import nibabel as nib
import numpy as np
from scipy import ndimage

DATA = Path(sys.argv[1] if len(sys.argv) > 1 else "/Volumes/BACH2TB/Tunka")
CASE = sys.argv[2] if len(sys.argv) > 2 else None
ROOT = Path(__file__).resolve().parents[1]
RAW = DATA / "nnUNet_raw" / "Dataset222_SBT"
PRED = {
    "Public model, as is": DATA / "analyses_2026-11" / "preds" / "tverskybce_pretrained",
    "Trained from scratch": DATA / "nnUNet_predictions" / "Dataset222_SBT" / "tverskybce_scratch_preds",
    "Fine-tuned": DATA / "nnUNet_predictions" / "Dataset222_SBT" / "tverskybce_finetune_preds",
}
S26 = np.ones((3, 3, 3), bool)


def comps(mask, vox):
    lab, n = ndimage.label(mask, structure=S26)
    if n == 0:
        return lab, []
    sizes = ndimage.sum_labels(mask, lab, np.arange(1, n + 1)) * vox
    return lab, [i + 1 for i in np.flatnonzero(sizes >= 20)]


def load(case):
    lab_img = nib.load(RAW / "labelsTs" / f"{case}.nii.gz")
    gt = np.isin(np.rint(lab_img.get_fdata()).astype(int), (1, 3))
    vox = float(np.prod(lab_img.header.get_zooms()[:3]))
    t1c = nib.load(RAW / "imagesTs" / f"{case}_0000.nii.gz").get_fdata().astype(np.float32)
    preds = {k: np.isin(np.rint(nib.load(d / f"{case}.nii.gz").get_fdata()).astype(int), (1, 3))
             for k, d in PRED.items()}
    return t1c, gt, preds, vox


def pick(cases):
    """Lesion found after fine-tuning but missed from scratch; prefer the largest."""
    best = None
    for case in cases:
        t1c, gt, preds, vox = load(case)
        g_lab, g_ids = comps(gt, vox)
        for i in g_ids:
            m = g_lab == i
            if preds["Fine-tuned"][m].any() and not preds["Trained from scratch"][m].any():
                size = m.sum() * vox
                if best is None or size > best[2]:
                    best = (case, i, size)
        print(case, "checked", flush=True)
    return best


def main():
    cases = sorted(p.name[:-7] for p in (RAW / "labelsTs").glob("*.nii.gz"))
    case, lesion, size = pick([CASE] if CASE else cases)
    t1c, gt, preds, vox = load(case)
    g_lab, g_ids = comps(gt, vox)
    les = g_lab == lesion
    # slice where the fine-tuned prediction covers the lesion most
    z = int(np.argmax((les & preds["Fine-tuned"]).sum((0, 1))))
    ax0, ax1 = [float(v) for v in ndimage.center_of_mass(les[:, :, z])]

    sl = lambda a: np.rot90(a[:, :, z])
    img = sl(t1c)
    fg = img[img > 0]
    lo, hi = np.percentile(fg, [1, 99.5])
    img = np.clip((img - lo) / (hi - lo), 0, 1)
    nz = np.argwhere(img > 0.02)
    (r0, c0), (r1, c1) = nz.min(0), nz.max(0) + 1

    counts = {}
    panels = [("Reference (tumour core)", gt)] + list(preds.items())
    fig, grid = plt.subplots(2, 4, figsize=(12, 6.4), dpi=150,
                             gridspec_kw={"height_ratios": [1.15, 1]})
    for k, (title, m) in enumerate(panels):
        ax, zax = grid[0, k], grid[1, k]
        ax.imshow(img[r0:r1, c0:c1], cmap="gray", interpolation="lanczos")
        p_lab, p_ids = comps(m, vox)
        gt_kept = np.isin(g_lab, g_ids)
        spurious = np.zeros_like(m)
        for j in p_ids:
            cm = p_lab == j
            if not gt_kept[cm].any():
                spurious |= cm
        found = m & ~spurious
        ov = np.zeros(img.shape + (4,))
        ov[sl(found)] = (0.0, 0.78, 0.55, 0.55)
        ov[sl(spurious)] = (0.95, 0.2, 0.6, 0.75)
        ax.imshow(ov[r0:r1, c0:c1], interpolation="nearest")
        # the lesion of interest: np.rot90 maps voxel (a0, a1) to row N-1-a1, column a0
        row, col = t1c.shape[1] - 1 - ax1, ax0
        circ = plt.Circle((col - c0, row - r0), 10, fill=False, lw=1.6, color="#ffb000", ls="--")
        ax.add_patch(circ)
        ax.set_title(title, fontsize=11, color="white")
        ax.axis("off")
        # zoom around the lesion
        R = 28
        y0, x0 = int(row) - R, int(col) - R
        zax.imshow(img[y0:y0 + 2 * R, x0:x0 + 2 * R], cmap="gray", interpolation="lanczos")
        zax.imshow(ov[y0:y0 + 2 * R, x0:x0 + 2 * R], interpolation="nearest")
        zax.add_patch(plt.Circle((R, R), 9, fill=False, lw=1.6, color="#ffb000", ls="--"))
        zax.axis("off")
        if title != "Reference (tumour core)":
            found_l = sum(bool(m[g_lab == i].any()) for i in g_ids)
            n_sp = sum(1 for j in p_ids if not gt_kept[p_lab == j].any())
            counts[title] = {"found": found_l, "of": len(g_ids), "spurious": n_sp}
    plt.tight_layout()
    out = ROOT / "static" / "img"
    out.mkdir(parents=True, exist_ok=True)
    fig.savefig(out / "ch2_case.png", bbox_inches="tight", facecolor="black")
    json.dump({"case_index": cases.index(case), "lesion_mm3": round(size, 1), "slice": z, "counts": counts},
              open(ROOT / "static" / "data" / "ch2_case.json", "w"), indent=1)
    print(case, lesion, round(size, 1), counts)


if __name__ == "__main__":
    main()
