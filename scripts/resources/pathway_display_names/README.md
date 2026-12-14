# Pathway display-name references

Curated files (committed):

- `token_typography.tsv` — per-token casing (tRNA, NF-kB, …)
- `phrase_typography.tsv` — whole-phrase hyphens/casing (SARS-CoV-2, …)
- `english_tokens.txt` — short tokens that should stay lower-case

Fetched files (gitignored; optional, improves Reactome/KEGG titles):

```bash
bash scripts/fetch_pathway_display_refs.sh
```

Apply to ETL output:

```bash
python scripts/apply_pathway_display_names.py --output-dir output
```

Design notes: see `scripts/harmonizenames/PATHWAY_DISPLAY_NAMES.md`.
