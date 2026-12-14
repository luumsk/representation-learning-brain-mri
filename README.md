# Representation Learning for Brain Pathology Analysis from Clinical Data and Volumetric Medical Imaging

Interactive project page for this PhD dissertation by Luu Minh Sao Khue (Novosibirsk State University, 2026).

**Live page: https://luumsk.github.io/representation-learning-brain-mri/**

**Dissertation text: [PDF on the Novosibirsk State University website](https://www.nsu.ru/upload/iblock/742/k0xxtb8mpjwryx00mcqn62i07etau4qx/%D0%9B%D1%8B%D1%83_%D0%94%D0%B8%D1%81%D1%81%D0%B5%D1%80%D1%82%D0%B0%D1%86%D0%B8%D1%8F.pdf)**

It is a static site (`index.html` + `static/`), with no build step, served by GitHub Pages from the root of the `main` branch.

## Preview locally

```bash
python -m http.server 8000   # then open http://localhost:8000
```

The page loads its data with `fetch`, so open it through a server, not as a `file://` path.

Views can be linked with URL parameters, for example [`?rep=untrained&mode=lodo&ds=MS-60&meth=LEACE`](https://luumsk.github.io/representation-learning-brain-mri/?rep=untrained&mode=lodo&ds=MS-60&meth=LEACE). The parameters are:

| Parameter | Values |
| --- | --- |
| `rep` | `handcrafted`, `untrained`, `medical`, `selfsup`, `brainiac`, `brainfm`, `3dino`, `sammed3d` |
| `mode` | `seq`, `ds`, `lodo` |
| `ds` | a dataset name |
| `meth` | `none`, `INLP`, `LEACE`, `CORAL`, `Adversarial` |

## Rebuilding the data

The scripts in `scripts/` read the chapter repositories and only write into `static/`. Each takes its source folder as the first argument; the defaults are the local paths.

```bash
python -m venv .venv && .venv/bin/pip install pandas pyarrow scikit-learn umap-learn nibabel matplotlib pillow scipy
.venv/bin/python scripts/export_ch1.py           # UMAP of the frozen embeddings, per-scan LODO predictions -> static/data/ch1.json
.venv/bin/python scripts/export_ch1_thumbs.py    # mid-slice thumbnails of the plotted scans -> static/img/ch1_thumbs.jpg
.venv/bin/python scripts/export_ch1_removal.py   # removal and conditional erasure summary -> static/data/ch1_removal.json
.venv/bin/python scripts/export_ch2.py           # clinical case figure -> static/img/ch2_case.png
.venv/bin/python scripts/export_ch3.py           # operating grid, recall by size, silent misses -> static/data/ch3.json
.venv/bin/python scripts/export_ch4.py           # indicator-loss simulation -> static/data/ch4.json
sh scripts/convert_figures.sh                    # figures from the dissertation
```

Run `export_ch1_thumbs.py` after `export_ch1.py`, because it reads the subsample that `export_ch1.py` writes.

| Chapter | Source |
| --- | --- |
| 1 | `brainfm-profiler/representation_utility` |
| 2 | BrainMetaSeg data folder (`nnUNet_raw`, `nnUNet_predictions`, `analyses_2026-11/preds`) |
| 3 | `SmallLesionMRI/results` |
| 4 | `Dissertation/analyses_2026-11/results/ch4` |

The interactive figures reproduce the values in the dissertation tables. For example, LODO transfer of the 8 encoders, small-lesion recall 0.873 vs 0.796 at threshold 0.5 and size 1, and the AUC drop of 0.04–0.07 with 20–34% of converters newly missed.
