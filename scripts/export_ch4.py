"""Export Chapter 4 simulation data for the project page.

Reads the indicator-error simulation of the dissertation analyses (read only)
and writes static/data/ch4.json: for each of the six models, AUC and share of
converters newly missed as the probability r of losing a positive
periventricular indicator grows, the measured small-lesion miss rates, and the
same sweep for models trained on perturbed indicators.
"""
import json
import sys
from pathlib import Path

import pandas as pd

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else
           "/Volumes/KHUE1TB/projects/Dissertation/analyses_2026-11/results/ch4")
OUT = Path(__file__).resolve().parents[1] / "static" / "data"

sim = pd.read_csv(SRC / "indicator_error_simulation.csv")
noisy = pd.read_csv(SRC / "indicator_noisy_training.csv")
models = list(dict.fromkeys(sim.model))

out = {"models": models, "sweep": {}, "measured": {}, "retrained": {}}
for m in models:
    s = sim[(sim.model == m) & (sim.group == "sweep")].sort_values("r_miss")
    out["sweep"][m] = [[round(r.r_miss, 2), round(r.auc_mean, 4), round(r.share_converters_newly_missed, 4)]
                       for r in s.itertuples()]
    me = sim[(sim.model == m) & (sim.group == "measured")]
    out["measured"][m] = {r.setting: [round(r.r_miss, 3), round(r.auc_mean, 4),
                                      round(r.share_converters_newly_missed, 4)] for r in me.itertuples()}
    n = noisy[noisy.model == m].sort_values("r_miss")
    out["retrained"][m] = [[round(r.r_miss, 2), round(r.auc_mean, 4), round(r.share_converters_newly_missed, 4)]
                           for r in n.itertuples()]

json.dump(out, open(OUT / "ch4.json", "w"), separators=(",", ":"))
full = {m: out["sweep"][m][-1] for m in models}
print("r=1:", {m: (round(out['sweep'][m][0][1] - v[1], 3), v[2]) for m, v in full.items()})
print("retrained r grid:", sorted(set(noisy.r_miss)))
