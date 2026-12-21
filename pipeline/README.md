# PCxN ETL pipeline

Scripts in this folder turn one or more raw PCxN pairwise pathway co-expression
TSV files - one per tissue - into the artifacts the site needs. The static UI
in `web/` is served from GitHub Pages and the built data is hosted on Hugging
Face. The main script, `prepare_pcxn_dataset.py`, produces a canonical
`pcxn_master.parquet` archive, per-pathway slice files for fast per-pathway
reads, and `pathway_index.json` / `tissues_index.json` directories for
frontend autocomplete and routing.

See the module docstring at the top of [prepare_pcxn_dataset.py](prepare_pcxn_dataset.py)
for the full output layout and design rationale.

## Setup

This dev host (CentOS 7, glibc 2.17) can't install current polars/pyarrow
wheels with the system Python - pip falls back to a source build that fails
(numpy needs GCC >= 9.3; this host has 4.8.5/8.2.0). Use a conda env with a
newer Python and these pinned, older package versions instead:

```bash
conda create -n pcxn-etl python=3.11 -y
conda activate pcxn-etl
pip install "numpy<2" "pyarrow==14.0.2" "polars==0.20.31"
```

On a machine with a newer glibc (>= 2.28), the unpinned constraints in
[requirements.txt](../requirements.txt) (`pip install -r requirements.txt`)
should work fine and are preferred there.

Next time, just `conda activate pcxn-etl` - no need to recreate the env.

## Running

From the project root, with the env active:

```bash
conda activate pcxn-etl

# Scan a directory for <tissue>_pathway_estimates.tsv[.gz] files:
python pipeline/prepare_pcxn_dataset.py \
  --input-dir data/inputs/pcxn \
  --output-dir data/outputs \
  --slice-format json

# Or name specific files explicitly (mix of plain/gzipped is fine):
python pipeline/prepare_pcxn_dataset.py \
  --input-tsv data/inputs/pcxn/brain_pathway_estimates.tsv data/inputs/pcxn/liver_pathway_estimates.tsv.gz \
  --output-dir data/outputs

# Recommended flags when the output feeds the site in web/:
# --sort-by abs_correlation matches how Explore ranks neighbors, and slices
# are uncapped by default (no --max-edges-per-slice needed) since data
# hosting is off GitHub (Hugging Face), not size-constrained.
python pipeline/prepare_pcxn_dataset.py \
  --input-dir data/inputs/pcxn \
  --output-dir data/outputs \
  --background-id gtex \
  --background-label GTEx \
  --slice-format json \
  --sort-by abs_correlation
```

Inputs must include **`Overlap.Coefficient`** and **`Jaccard.Index`** on every
edge row; they are stored as `overlap_coefficient` / `jaccard_index` in
slices and `pcxn_master.parquet`. When regenerating TSVs from `.bin` runs,
`convert_bin_to_tsv.py` forwards those two columns from
`combined_estimates/pathway_estimates.tsv` onto every tissue file (they are
gene-set metrics and identical across tissues).

After generating `data/outputs/`, tag each pathway with a `collection`/`source_db`
facet (see [tag_pathway_collections.py](tag_pathway_collections.py) for the
classifier rules) - the `web/` collection filter reads these fields:

```bash
python pipeline/tag_pathway_collections.py --output-dir data/outputs
```

Then add human-readable **`display_name`** fields on every tissue
`pathway_index.json` (systematic `pathway_name` / edge keys are unchanged).
Curated typography lives under `resources/pathway_display_names/`; optional
Reactome/KEGG refs improve capitalisation (R1):

```bash
bash scripts/fetch_pathway_display_refs.sh   # once; skip to use rule-based names only
python pipeline/apply_pathway_display_names.py --output-dir data/outputs
# optional inspection table:
# python pipeline/apply_pathway_display_names.py --output-dir data/outputs --write-tsv
```

Each input file is one tissue under an **expression background** (default
`gtex`). Ids are stable path segments; edit **`labels.json`** for background
display names without rebuilding data:

```
data/outputs/
  catalogs_index.json
  labels.json
  gene_membership.json              <- shared across backgrounds (place manually)
  gtex/
    tissues_index.json
    <tissue_id>/pcxn_master.parquet
    <tissue_id>/pathways/<pathway_id>.json
    <tissue_id>/pathway_index.json
```

The script logs progress per phase (ingest -> shuffle, per-bucket
processing, index write) and per tissue, then ends with a validation report
(row counts, compression ratio, slice file stats, and a round-trip check on
a sample pathway). A tissue that fails is logged and skipped rather than
aborting the whole batch; the process exits non-zero if any tissue failed
or failed validation.

Run `python pipeline/prepare_pcxn_dataset.py --help` for the full list of
options (column overrides, `--num-buckets` / `--batch-size-mb` for tuning
memory use on very large files, `--pvalue-mode`, `--sort-by`,
`--max-edges-per-slice`, etc).

## Running the whole pipeline in one command

[run_pipeline.py](run_pipeline.py) chains three stages -
`convert_bin_to_tsv.py` (optional, off by default) -> `prepare_pcxn_dataset.py`
-> `tag_pathway_collections.py` - driven by one YAML config instead of
running each by hand:

```bash
cp pipeline/pipeline.example.yaml pipeline.yaml   # then edit paths in it
python pipeline/run_pipeline.py --config pipeline.yaml

# See the resolved command for each stage without running anything:
python pipeline/run_pipeline.py --config pipeline.yaml --dry-run
```

Each stage has its own `enabled` switch in the config - e.g. leave
`bin_conversion.enabled: false` (the default) once `data/` already has the
`<tissue>_pathway_estimates.tsv` files you need, and only `website_etl` +
`tag_collections` will run. A stage that fails stops the pipeline
immediately, since each stage's output feeds the next. See
[pipeline.example.yaml](pipeline.example.yaml) for every available option
and what each one maps to.

## Gene-to-pathway membership (`gene_membership.json`)

[build_gene_membership.py](build_gene_membership.py) builds a
`gene_membership.json` for one geneset **build** (not per tissue - every
tissue built from the same `pathway_table.csv` shares the identical
pathway universe, so one file covers all of them):

```bash
python pipeline/build_gene_membership.py \
  --pathway-table /path/to/pcxn_v2/input/gene_sets/<build>/pathway_table.csv \
  --entrez-symbol-db pipeline/resources/entrez_gene_symbols.json \
  --output data/outputs/gene_membership/<build>.json
```

It reads the sibling `pcxn_v2` R pipeline's own `pathway_table.csv`
directly (no MSigDB GMT files needed - those are what the old version of
this script depended on, and they don't persist on this host), joins each
pathway's Entrez IDs against a local symbol lookup, and tags each pathway
with the same `collection`/`source_db` classifier
[tag_pathway_collections.py](tag_pathway_collections.py) uses.

The symbol lookup (`--entrez-symbol-db`) is a plain JSON file, not a SQL
database - a one-time snapshot of `org.Hs.eg.db`, produced by
[snapshot_entrez_symbols.py](snapshot_entrez_symbols.py):

```bash
python pipeline/snapshot_entrez_symbols.py \
  --org-hs-eg-db /data/resources/tools/R/4.3.2/library/org.Hs.eg.db/extdata/org.Hs.eg.sqlite \
  --output pipeline/resources/entrez_gene_symbols.json
```

This only needs to be re-run if a fresher annotation snapshot is ever
wanted - it's not part of the regular pipeline. Design
rationale: `pathway_table.csv` is used instead of GMT files, and Entrez→symbol
needs no per-tissue input because every tissue built from the same geneset
shares one pathway universe.
