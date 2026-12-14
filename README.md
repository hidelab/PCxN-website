# PCxN Explore

A static **Pathway Co-Activity Map**. Given a pathway — or a group of pathways — it shows which other pathways rise and fall with it across public expression experiments, including pairs that share no genes.

The site is plain HTML, CSS, and JavaScript. There is no app server. The UI lives in `explore-site/` (HumanBase-inspired theme) and is meant to be hosted on **GitHub Pages**. Pathway indexes and per-pathway slices are served from [Hugging Face](https://huggingface.co/datasets/sgupta15/pcxn-explore-data).

**The question it answers:** which pathways correlate with the one you are studying?

## What you can do

- Choose an expression **background** and one or more **tissues** (current published set: TCGA primary tumors, plus a `combined` average), then a **collection** / source database filter (Reactome, WikiPathways, KEGG, BioCarta, PID, and smaller sources under MSigDB C2 CP).
- Add pathways to named **groups**, then **Build network**.
- Inspect the neighborhood as a Cytoscape **network**, a sortable **edge table**, a **heatmap**, and a **pathway table**.
- Filter on **|r|**, **Overlap**, and **Jaccard** (FDR is held fixed internally at 0.05). Optional **edge contrast** scales stroke by relative strength.
- Look up pathways **from a gene list** (over-representation with BH-adjusted q-values). Example lists in that dialog are illustrative marker genes, not experimental data.
- Open **Genes of Interest** vs **Pathway Genes**, linked-pathway views, cluster labels, and shareable URLs (tissue, groups, pathways, cutoffs).

Also see in-app **Documentation** and **API** pages (`explore-site/documentation.html`, `explore-site/api.html`).

Correlation is Pearson-style pathway co-activity (`r`). Red edges are positive, blue negative. Node size follows degree in the current graph. Threshold changes can re-filter without a full re-layout when possible.

A query is capped at **60 slice fetches**: `tissues × (selected pathways + topN) ≤ 60`. Lower Top N, fewer tissues, or fewer seeds if you hit the limit. Top N `0` draws only edges among the selected pathways.

## Data

| | |
| --- | --- |
| Pathways | ~3,349 (MSigDB C2 CP; sources include REACTOME, WP, KEGG, BIOCARTA, PID, …) |
| Tissues | 33 TCGA primary cohorts (+ `combined`) |
| Hosted data | [sgupta15/pcxn-explore-data](https://huggingface.co/datasets/sgupta15/pcxn-explore-data) |

Each tissue folder has a `pathway_index.json` and one JSON **slice** per pathway (that pathway’s correlations to every other pathway). `tissues_index.json` lists tissues. `gene_membership.json` is tissue-independent and loads when you use gene lookup or pathway genes.

`explore-site/config.js` points the site at the Hugging Face bucket resolve URL (`…/buckets/sgupta15/pcxn-explore-data/resolve`). Optionally set `DATA_BACKEND` to `parquet-api` (or `?backend=parquet-api`) to query the [HF Space batch API](https://sgupta15-pcxn.hf.space) instead of per-slice JSON.

Local ETL output under `output/` and raw dumps under `data/` are **not** committed; publish them to Hugging Face separately.

## Repository layout

```
explore-site/     # live UI (host this on GitHub Pages)
scripts/          # ETL: TSV → per-pathway JSON slices + indexes
OLD/              # local archives only (gitignored)
output/           # local built dataset (gitignored; publish to HF)
data/             # local raw pathway estimate TSVs (gitignored)
.nojekyll         # allow GitHub Pages to serve this tree as-is
```

## Run the site

Serve `explore-site/` with any static file server. The page fetches data from Hugging Face by default.

```bash
cd explore-site
python3 -m http.server 8000
```

Open `http://localhost:8000/index.html`.

From the repo root you can instead run `python3 -m http.server 8000` and open `/explore-site/index.html`. Point `PRODUCTION_DATA_BASE_URL` in `explore-site/config.js` at a local `output/` tree if you are iterating on ETL without Hugging Face.

## How to cite

A manuscript describing this tool is in preparation. Citation details will be added here when it is available.
