# PCxN Explore

A static **Pathway Co-Activity Map**. Given a pathway — or a group of pathways — it shows which other pathways rise and fall with it across public expression experiments, including pairs that share no genes.

The site is plain HTML, CSS, and JavaScript. There is no app server. The UI lives in `web/` (HumanBase-inspired theme), the single deployment root for **GitHub Pages**. Pathway indexes and per-pathway slices are served from [Hugging Face](https://huggingface.co/datasets/sgupta15/pcxn-explore-data).

**The question it answers:** which pathways correlate with the one you are studying?

## What you can do

- Choose an expression **background** and one or more **tissues** (current published set: TCGA primary tumors, plus a `combined` average), then a **collection** / source database filter (Reactome, WikiPathways, KEGG, BioCarta, PID, and smaller sources under MSigDB C2 CP).
- Add pathways to named **groups**, then **Build network**.
- Inspect the neighborhood as a Cytoscape **network**, a sortable **edge table**, a **heatmap**, and a **pathway table**.
- Filter on **|r|**, **Overlap**, and **Jaccard** (FDR is held fixed internally at 0.05). Optional **edge contrast** scales stroke by relative strength.
- Look up pathways **from a gene list** (over-representation with BH-adjusted q-values). Example lists in that dialog are illustrative marker genes, not experimental data.
- Open **Genes of Interest** vs **Pathway Genes**, linked-pathway views, cluster labels, and shareable URLs (tissue, groups, pathways, cutoffs).

Also see in-app **Documentation** and **API** pages (`web/documentation.html`, `web/api.html`).

Correlation is Pearson-style pathway co-activity (`r`). Red edges are positive, blue negative. Node size follows degree in the current graph. Threshold changes can re-filter without a full re-layout when possible.

A query is capped at **300 slice fetches**: `tissues × (selected pathways + topN) ≤ 300`. Lower Top N, fewer tissues, or fewer seeds if you hit the limit. Top N `0` draws only edges among the selected pathways.

## Data

| | |
| --- | --- |
| Pathways | ~3,349 (MSigDB C2 CP; sources include REACTOME, WP, KEGG, BIOCARTA, PID, …) |
| Tissues | 33 TCGA primary cohorts (+ `combined`) |
| Hosted data | [sgupta15/pcxn-explore-data](https://huggingface.co/datasets/sgupta15/pcxn-explore-data) |

Each tissue folder has a `pathway_index.json` and one JSON **slice** per pathway (that pathway’s correlations to every other pathway). `tissues_index.json` lists tissues. `gene_membership.json` is tissue-independent and loads when you use gene lookup or pathway genes.

`web/js/config.js` points the site at the Hugging Face bucket resolve URL (`…/buckets/sgupta15/pcxn-explore-data/resolve`). Optionally set `DATA_BACKEND` to `parquet-api` (or `?backend=parquet-api`) to query the [HF Space batch API](https://sgupta15-pcxn.hf.space) instead of per-slice JSON.

Build products (`data/outputs/`) and raw inputs (`data/inputs/`) are gitignored. Everything over 50 MB lives on Hugging Face (see above), not in git.

## Quick start

Python **3.11** (matches CI). The standard Hide Lab commands:

```bash
make setup   # install runtime + dev dependencies
make smoke   # run the pipeline on the tiny bundled fixture (offline)
make test    # pytest suite
make build   # full ETL: data/inputs/pcxn -> data/outputs (needs the raw TSVs)
make serve   # serve web/ at http://localhost:8000
```

The site fetches data from Hugging Face by default. To iterate on ETL output locally, note that `make serve` serves only `web/`, so it cannot reach `data/outputs`. Instead, serve the repo root (`python3 -m http.server 8000`) and point `PRODUCTION_DATA_BASE_URL` in `web/js/config.js` at `http://localhost:8000/data/outputs`.

## Repository layout

This repo follows the [Hide Lab web-tool repository standard](https://github.com/hidelab/lab-github-guide/blob/main/webtool_github_repository_standard.md).

```text
pcxn_v2_website/
|-- README.md  CITATION.cff  CHANGELOG.md  DATA_SOURCES.md
|-- Makefile                  # setup, smoke, test, build, serve
|-- requirements.txt          # pipeline runtime dependencies
|-- requirements-dev.txt      # pytest
|-- pyproject.toml  .env.example  .gitignore  .gitattributes  .nojekyll
|
|-- data/
|   |-- inputs/pcxn/          # <tissue>_pathway_estimates.tsv.gz  (raw, gitignored)
|   `-- outputs/              # ETL build products (gitignored; published to Hugging Face)
|-- pipeline/                 # ETL: TSV -> per-pathway JSON slices + indexes
|   `-- fixtures/             # tiny bundled input used by `make smoke`
|-- web/                      # the production site (GitHub Pages root)
|   |-- index.html  api.html  documentation.html
|   `-- css/  js/  images/    # styles; scripts (config.js + app split into js/*.js, loaded in order by index.html; main.js last); logos and example figures
|-- scripts/                  # operational tasks
|   |-- audits/               # check_hf_dataset.py and other by-hand checks
|   |-- hooks/  replay/       # git hooks; targeted output patches
|   `-- fetch_pathway_display_refs.sh
|-- tests/
|-- docs/
|   |-- design/               # architecture notes, UI change history
|   `-- case_studies/
`-- .github/workflows/        # ci.yml, deploy.yml
```

`OLD/` is a local archive and is gitignored. No `benchmarks/` or `paper/` folder yet; add them from the standard when needed.

Output file names (`catalogs_index.json`, `<background>/<tissue>/pathways/*.json`, ...) predate the `<tool>_<content>` convention and are kept because the live site and the Hugging Face dataset address them by those names.

## How to cite

A manuscript describing this tool is in preparation. Citation details will be added here when it is available.
