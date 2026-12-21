# Data Sources & Provenance

## Inputs (`data/inputs/pcxn/`, gitignored)

| File pattern | Content | How to obtain |
| :--- | :--- | :--- |
| `<tissue>_pathway_estimates.tsv.gz` | Pairwise PCxN pathway correlations per TCGA primary-tumor cohort (33) plus `combined`; includes `Overlap.Coefficient` and `Jaccard.Index` | Produced by the lab's PCxN run; converted with `pipeline/convert_bin_to_tsv.py`. Files are multi-GB and not in git. |

Pathway universe: MSigDB C2 CP (~3,349 pathways; Reactome, WikiPathways, KEGG, BioCarta, PID, others).

## Outputs (`data/outputs/`, gitignored)

Per-pathway JSON slices, `pathway_index.json`, `tissues_index.json`, `catalogs_index.json`, `labels.json`, `gene_membership.json`, and `pcxn_master.parquet` per tissue (about 178 GB total). Hosted at <https://huggingface.co/datasets/sgupta15/pcxn-explore-data>. File names follow the live site's addressing rather than the `<tool>_<content>` convention.

## Reference data

- `pipeline/resources/entrez_gene_symbols.json`: Entrez ID to symbol snapshot (org.Hs.eg.db), see `pipeline/snapshot_entrez_symbols.py`.
- Reactome and KEGG pathway titles are fetched on demand by `scripts/fetch_pathway_display_refs.sh` (gitignored).
