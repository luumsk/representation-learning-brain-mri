#!/bin/sh
# Copy figures from the dissertation and chapter repos (read only) into static/img.
set -e
D=${DISS:-/Volumes/KHUE1TB/projects/Dissertation}
S=${SLM:-/Volumes/KHUE1TB/projects/SmallLesionMRI}
O=$(dirname "$0")/../static/img
png() { pdftocairo -png -singlefile -r 200 "$1" "$O/$2"; }
png "$D/sections/datasets/figures/identify_vs_transfer.pdf" ch1_identify_vs_transfer
png "$D/sections/datasets/figures/corpus_composition.pdf" ch1_corpus
png "$D/sections/transfer_learning/figures/ft_minus_scratch.pdf" ch2_ft_minus_scratch
png "$D/sections/small_lesions/figures/qual_lesion_gallery.pdf" ch3_gallery
png "$D/sections/small_lesions/figures/qual_probability_maps.pdf" ch3_probability_maps
png "$D/analyses_2026-11/results/ch4/indicator_error_simulation.pdf" ch4_simulation
cp "$S/figures/teaser/fig_teaser.png" "$O/ch3_teaser.png"
cp "$D/sections/cis_to_cdms/figures/pv_ventricles_P13_T1.png" "$O/ch4_pv_ventricles.png"
cp "$D/presentation/pre-defense/figures/seq_consistency_a.png" "$O/ch1_seq_consistency.png"
