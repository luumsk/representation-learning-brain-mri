"""Export the Chapter 1 removal summary for the project page.

For every representation: dataset identification and held-out sequence transfer
(balanced accuracy, 10 multi-sequence held-out datasets) before and after each
post-hoc removal method fitted inside the LODO splits, with the matched random
control, and the conditional erasure that removes the dataset while keeping the
sequence. Also the decodability table of the chapter. Writes
static/data/ch1_removal.json.
"""
import json
import re
import sys
from pathlib import Path

import pandas as pd

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else
           "/Volumes/KHUE1TB/projects/brainfm-profiler/representation_utility") / "results" / "tables"
OUT = Path(__file__).resolve().parents[1] / "static" / "data"

s = pd.read_csv(SRC / "removal_lodo_summary.csv")
out = {}
for r in s.itertuples():
    d = out.setdefault(r.representation, {"before": {"transfer": round(r.multi_balanced_acc_before, 3),
                                                     "dataset": round(r.dataset_bacc_before, 3),
                                                     "sequence": round(r.sequence_bacc_before, 3)}})
    d[r.method] = {"transfer": round(r.multi_balanced_acc_after, 3),
                   "control": round(r.multi_balanced_acc_control, 3),
                   "p": round(r.multi_balanced_acc_p_after_vs_before, 3),
                   "dataset": round(r.dataset_bacc_after, 3),
                   "sequence": round(r.sequence_bacc_after, 3)}

# conditional erasure: "rep & cond_full & dims & transfer & delta ... & p & single & seq & dataset & dataset_t1"
tex = (SRC / "conditional_erasure_summary.tex").read_text().replace("\\_", "_")
for line in tex.splitlines():
    m = re.match(r"\s*(\w+) & cond_full & ([^\\]+)\\\\", line)
    if m and m.group(1) in out:
        v = [float(x) for x in m.group(2).split("&")]
        out[m.group(1)]["Conditional"] = {"transfer": v[1], "p": v[6], "sequence": v[8], "dataset": v[9]}

json.dump(out, open(OUT / "ch1_removal.json", "w"), indent=0)
print({k: (v["before"]["transfer"], v.get("Conditional", {}).get("transfer")) for k, v in out.items()})
