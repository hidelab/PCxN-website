# Architecture

PCxN Explore is a static site (`web/`) reading pre-built per-pathway JSON slices from Hugging Face. `pipeline/` turns raw `<tissue>_pathway_estimates.tsv.gz` files (`data/inputs/pcxn/`) into those slices (`data/outputs/`); the outputs are uploaded to the Hugging Face dataset because they are far over 50 MB. An optional parquet API (HF Space) is an alternative backend, selected by `DATA_BACKEND` in `web/config.js`. There is no duplicate algorithm in Python and JS, so no logic-parity hook is needed.
