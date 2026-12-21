#!/usr/bin/env bash
# Purpose: download Reactome / KEGG pathway title lists used by apply_pathway_display_names.py (R1).
# Curated files (token_typography.tsv, phrase_typography.tsv, english_tokens.txt) are
# version-controlled and are NOT overwritten here.
# Required env vars: none (public Reactome/KEGG endpoints).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REF="$ROOT/pipeline/resources/pathway_display_names"
mkdir -p "$REF"

for f in token_typography.tsv phrase_typography.tsv english_tokens.txt; do
  if [[ ! -f "$REF/$f" ]]; then
    echo "Missing curated file: $REF/$f" >&2
    exit 1
  fi
done

curl -fsSL -o "$REF/ReactomePathways.txt"  https://reactome.org/download/current/ReactomePathways.txt
curl -fsSL -o "$REF/kegg_hsa_pathways.tsv" https://rest.kegg.jp/list/pathway/hsa
curl -fsSL -o "$REF/reactome_version.txt"  https://reactome.org/ContentService/data/database/version
curl -fsSL https://rest.kegg.jp/info/pathway | head -3 > "$REF/kegg_info.txt"

echo "Wrote refs under $REF"
shasum -a 256 "$REF/ReactomePathways.txt" "$REF/kegg_hsa_pathways.tsv"
echo "Reactome release: $(cat "$REF/reactome_version.txt")"
