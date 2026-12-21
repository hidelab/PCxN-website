#!/usr/bin/env python3
"""
Add human-readable display_name fields to every pathway_index.json under an ETL
catalog root. Does not change pathway_name / pathway_id (edge slices key on those).

Rules (same contract as the original harmonizenames builder):
  R1 - Reactome/KEGG official title only when character-identical after
       MSigDB-style normalisation.
  R2 - de-prefix + token casing via curated typography + gene symbols + English list.

Usage:
  bash scripts/fetch_pathway_display_refs.sh   # once (optional; enables R1)
  python pipeline/apply_pathway_display_names.py --output-dir data/outputs
"""

from __future__ import annotations

import argparse
import csv
import json
import logging
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Dict, List, Optional, Tuple

logger = logging.getLogger("apply_pathway_display_names")

SCRIPTS_DIR = Path(__file__).resolve().parent
DEFAULT_REF_DIR = SCRIPTS_DIR / "resources" / "pathway_display_names"
DEFAULT_GENE_SYMBOLS = SCRIPTS_DIR / "resources" / "entrez_gene_symbols.json"

PREFIXES = [
    (r"^KEGG_MEDICUS_REFERENCE_", "KEGG", "KEGG MEDICUS reference"),
    (r"^KEGG_MEDICUS_VARIANT_", "KEGG", "KEGG MEDICUS variant"),
    (r"^KEGG_MEDICUS_PATHOGEN_", "KEGG", "KEGG MEDICUS pathogen"),
    (r"^KEGG_MEDICUS_ENV_FACTOR_", "KEGG", "KEGG MEDICUS environmental factor"),
    (r"^KEGG_", "KEGG", "KEGG legacy"),
    (r"^REACTOME_", "REACTOME", "Reactome"),
    (r"^BIOCARTA_", "BIOCARTA", "BioCarta"),
    (r"^PID_", "PID", "PID"),
    (r"^WP_", "WP", "WikiPathways"),
    (r"^SA_", "SA", "SignalingAlliance"),
    (r"^SIG_", "SIG", "Signaling Gateway"),
    (r"^HALLMARK_", "HALLMARK", "Hallmark"),
    (r"^GO_", "GO", "GO"),
]

ACRONYM_SHAPES = [
    re.compile(r"^[IVX]+$"),
    re.compile(r"^\d+[A-Z]+\d*$"),
    re.compile(r"^[A-Z]+\d+[A-Z0-9]*$"),
]
BAND = re.compile(r"^(\d+)([PQ])(\d*)$")
LOWER_ALWAYS = {
    "OF", "AND", "OR", "THE", "TO", "IN", "BY", "FOR", "WITH", "FROM", "VIA", "AT", "ON",
    "DURING", "INTO", "ITS", "AS", "IS", "ARE", "THAT", "THIS", "AN", "A",
}
TYPOGRAPHY_SOURCES = ("REACTOME", "KEGG")


def norm(s: str) -> str:
    return re.sub(r"[^A-Z0-9]+", "_", s.upper()).strip("_")


def load_reactome(path: Path, species: str) -> Dict[str, Tuple[str, str]]:
    buckets: Dict[str, List[Tuple[str, str]]] = defaultdict(list)
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            parts = line.rstrip("\n").split("\t")
            if len(parts) == 3 and parts[2] == species:
                buckets[norm(parts[1])].append((parts[0], parts[1]))
    return {k: v[0] for k, v in buckets.items() if len({n for _, n in v}) == 1}


def load_kegg(path: Path) -> Dict[str, Tuple[str, str]]:
    buckets: Dict[str, List[Tuple[str, str]]] = defaultdict(list)
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            if not line.strip():
                continue
            acc, name = line.rstrip("\n").split("\t")[:2]
            name = re.sub(r"\s*-\s*Homo sapiens \(human\)$", "", name)
            buckets[norm(name)].append((acc, name))
    return {k: v[0] for k, v in buckets.items() if len({n for _, n in v}) == 1}


def load_gene_symbols(path: Path, min_len: int) -> set:
    with open(path, encoding="utf-8") as fh:
        tbl = json.load(fh)
    return {
        rec["symbol"].upper()
        for rec in tbl.values()
        if rec.get("symbol") and len(rec["symbol"]) >= min_len
    }


def load_english_tokens(path: Path) -> set:
    out = set()
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if line and not line.startswith("#"):
                out.add(line.upper())
    return out


def load_typography(path: Path) -> Dict[str, str]:
    out: Dict[str, str] = {}
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.rstrip("\n")
            if not line or line.startswith("#"):
                continue
            tok, rep = line.split("\t")[:2]
            out[tok.upper()] = rep
    return out


def load_phrases(path: Path) -> List[Tuple[str, str]]:
    phrases: List[Tuple[str, str]] = []
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.rstrip("\n")
            if line and not line.startswith("#"):
                a, b = line.split("\t")[:2]
                phrases.append((a, b))
    phrases.sort(key=lambda x: -len(x[0]))
    return phrases


def strip_prefix(pathway_id: str) -> Tuple[str, str, str]:
    for pat, src, sub in PREFIXES:
        if re.match(pat, pathway_id):
            return re.sub(pat, "", pathway_id), src, sub
    return pathway_id, "OTHER", "Other"


def cast_token(tok: str, first: bool, symbols: set, typo: dict, english: set, max_acr: int) -> str:
    if tok in typo:
        return typo[tok]
    m = BAND.match(tok)
    if m:
        return f"{m.group(1)}{m.group(2).lower()}{m.group(3)}"
    if any(p.match(tok) for p in ACRONYM_SHAPES):
        return tok
    if tok in symbols:
        return tok
    if len(tok) == 1 and tok.isalpha() and tok not in LOWER_ALWAYS:
        return tok
    if tok in LOWER_ALWAYS:
        return tok.capitalize() if first else tok.lower()
    if len(tok) <= max_acr and tok not in english:
        return tok
    low = tok.lower()
    return low.capitalize() if first else low


def apply_phrases(name: str, phrases: List[Tuple[str, str]]) -> str:
    for src_p, dst_p in phrases:
        name = re.sub(
            r"(?<![A-Za-z0-9])" + re.escape(src_p) + r"(?![A-Za-z0-9])",
            dst_p,
            name,
        )
    return name


def rule_based_name(
    body: str,
    symbols: set,
    typo: dict,
    english: set,
    max_acr: int,
    phrases: List[Tuple[str, str]],
) -> str:
    toks = [t for t in body.split("_") if t]
    out = [cast_token(t, i == 0, symbols, typo, english, max_acr) for i, t in enumerate(toks)]
    name = " ".join(out)
    if name and name[0].islower() and toks and toks[0] not in typo:
        name = name[0].upper() + name[1:]
    return apply_phrases(name, phrases)


def discover_pathway_indexes(output_dir: Path) -> List[Path]:
    targets: List[Path] = []
    catalogs_path = output_dir / "catalogs_index.json"
    legacy_manifest = output_dir / "tissues_index.json"
    manifests: List[Path] = []
    if catalogs_path.exists():
        with open(catalogs_path, encoding="utf-8") as fh:
            catalogs = json.load(fh)
        for bg in catalogs.get("backgrounds") or []:
            rel = bg.get("tissues_index")
            if rel:
                manifests.append(output_dir / rel)
    elif legacy_manifest.exists():
        manifests.append(legacy_manifest)
    else:
        raise SystemExit(f"No catalogs_index.json or tissues_index.json under {output_dir}")

    for manifest_path in manifests:
        if not manifest_path.exists():
            logger.error("Missing tissues index, skipping: %s", manifest_path)
            continue
        with open(manifest_path, encoding="utf-8") as fh:
            manifest = json.load(fh)
        base = manifest_path.parent
        for tissue in manifest.get("tissues") or []:
            rel = tissue.get("pathway_index")
            if rel:
                targets.append(base / rel)
    return targets


def build_display_map(
    pathway_ids: List[str],
    ref_dir: Path,
    gene_symbols: Path,
    max_acronym_len: int,
    min_gene_symbol_len: int,
) -> Tuple[Dict[str, dict], Counter]:
    typo_path = ref_dir / "token_typography.tsv"
    english_path = ref_dir / "english_tokens.txt"
    phrase_path = ref_dir / "phrase_typography.tsv"
    for required in (typo_path, english_path, phrase_path, gene_symbols):
        if not required.exists():
            raise SystemExit(f"Required file missing: {required}")

    reactome_path = ref_dir / "ReactomePathways.txt"
    kegg_path = ref_dir / "kegg_hsa_pathways.tsv"
    reactome: Dict[str, Tuple[str, str]] = {}
    kegg: Dict[str, Tuple[str, str]] = {}
    if reactome_path.exists() and kegg_path.exists():
        reactome = load_reactome(reactome_path, "Homo sapiens")
        kegg = load_kegg(kegg_path)
        logger.info("R1 refs loaded (Reactome %d, KEGG %d unique titles)", len(reactome), len(kegg))
    else:
        logger.warning(
            "Reactome/KEGG refs not found under %s — R1 skipped (run scripts/fetch_pathway_display_refs.sh). Using R2 only.",
            ref_dir,
        )

    symbols = load_gene_symbols(gene_symbols, min_gene_symbol_len)
    typo = load_typography(typo_path)
    english = load_english_tokens(english_path)
    phrases = load_phrases(phrase_path)
    ref_for = {"REACTOME": reactome, "KEGG": kegg}

    rows: Dict[str, dict] = {}
    rule_counts: Counter = Counter()
    for pid in sorted(set(pathway_ids)):
        body, src, sub = strip_prefix(pid)
        key = norm(body)
        accession, display, rule = "", "", ""
        if src in TYPOGRAPHY_SOURCES and ref_for.get(src):
            hit = ref_for[src].get(key)
            if hit and norm(hit[1]) == key:
                accession, official = hit
                display, rule = official, f"R1_source_typography:{src}"
        if not display:
            display = rule_based_name(body, symbols, typo, english, max_acronym_len, phrases)
            rule = "R2_rule_based"
        rule_counts[rule] += 1
        rows[pid] = {
            "pathway_id": pid,
            "display_name": display,
            "display_name_with_source": f"{display} ({sub})",
            "source_db": src,
            "subcollection": sub,
            "name_rule": rule,
            "source_accession": accession,
        }

    by_name: Dict[str, List[str]] = defaultdict(list)
    for pid, r in rows.items():
        by_name[r["display_name"].lower()].append(pid)
    for pid, r in rows.items():
        ambiguous = len(by_name[r["display_name"].lower()]) > 1
        r["is_ambiguous"] = int(ambiguous)

    return rows, rule_counts


def stamp_index(path: Path, display_map: Dict[str, dict]) -> Tuple[int, int]:
    with open(path, encoding="utf-8") as fh:
        payload = json.load(fh)
    pathways = payload.get("pathways") or []
    hit = miss = 0
    for entry in pathways:
        pid = entry.get("pathway_id") or entry.get("pathway_name")
        row = display_map.get(pid)
        if not row:
            miss += 1
            continue
        entry["display_name"] = row["display_name"]
        entry["display_name_with_source"] = row["display_name_with_source"]
        entry["subcollection"] = row["subcollection"]
        entry["is_ambiguous"] = row["is_ambiguous"]
        hit += 1
    payload["display_names"] = {"built_by": Path(__file__).name}
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, separators=(",", ":"))
    return hit, miss


def parse_args(argv=None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--output-dir", type=Path, required=True, help="ETL catalog root (contains catalogs_index.json)")
    p.add_argument(
        "--pathway-index",
        type=Path,
        default=None,
        help="Canonical pathway_index.json to define the pathway universe (default: first discovered under --output-dir)",
    )
    p.add_argument("--ref-dir", type=Path, default=DEFAULT_REF_DIR, help="Curated + fetched reference directory")
    p.add_argument("--gene-symbols", type=Path, default=DEFAULT_GENE_SYMBOLS)
    p.add_argument(
        "--write-tsv",
        action="store_true",
        help="Also write <output-dir>/pathway_display_names.tsv for inspection",
    )
    p.add_argument("--max-acronym-len", type=int, default=6)
    p.add_argument("--min-gene-symbol-len", type=int, default=2)
    p.add_argument("--log-level", default="INFO")
    return p.parse_args(argv)


def main(argv=None) -> int:
    args = parse_args(argv)
    logging.basicConfig(level=getattr(logging, args.log_level.upper()), format="%(asctime)s %(levelname)s %(message)s")

    indexes = discover_pathway_indexes(args.output_dir)
    if not indexes:
        raise SystemExit(f"No pathway_index.json files found under {args.output_dir}")

    canonical = args.pathway_index or indexes[0]
    if not canonical.exists():
        raise SystemExit(f"Canonical pathway index not found: {canonical}")

    with open(canonical, encoding="utf-8") as fh:
        index = json.load(fh)
    pathway_ids = [
        p.get("pathway_id") or p.get("pathway_name")
        for p in (index.get("pathways") or [])
        if p.get("pathway_id") or p.get("pathway_name")
    ]
    if not pathway_ids:
        raise SystemExit(f"No pathways in {canonical}")

    logger.info("Building display names from %s (%d pathways)", canonical, len(pathway_ids))
    display_map, rule_counts = build_display_map(
        pathway_ids,
        args.ref_dir,
        args.gene_symbols,
        args.max_acronym_len,
        args.min_gene_symbol_len,
    )
    logger.info("Rule counts: %s", dict(rule_counts))
    ambiguous = sum(1 for r in display_map.values() if r["is_ambiguous"])
    logger.info("Ambiguous display names: %d pathways", ambiguous)

    if args.write_tsv:
        tsv_path = args.output_dir / "pathway_display_names.tsv"
        fields = [
            "pathway_id",
            "display_name",
            "display_name_with_source",
            "source_db",
            "subcollection",
            "name_rule",
            "source_accession",
            "is_ambiguous",
        ]
        with open(tsv_path, "w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=fields, delimiter="\t", lineterminator="\n")
            w.writeheader()
            for pid in sorted(display_map):
                w.writerow(display_map[pid])
        logger.info("Wrote %s", tsv_path)

    total_hit = total_miss = 0
    for path in indexes:
        if not path.exists():
            logger.error("Not found, skipping: %s", path)
            continue
        hit, miss = stamp_index(path, display_map)
        total_hit += hit
        total_miss += miss
        logger.info("%s: tagged %d pathways (%d missing from map)", path, hit, miss)

    if total_miss:
        logger.warning(
            "%d pathway entries across indexes were not in the canonical map "
            "(different pathway universes across backgrounds?)",
            total_miss,
        )
    logger.info("Done. Stamped %d pathway entries across %d indexes.", total_hit, len(indexes))
    return 0


if __name__ == "__main__":
    sys.exit(main())
