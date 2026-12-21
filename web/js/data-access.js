"use strict";
/* Data URLs, JSON and parquet-API fetching, neighborhood/edge normalisation. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

function catalogDataPath(path) {
  const clean = String(path || "").replace(/^\/+/, "");
  if (legacyFlatLayout || !activeBackgroundId) return clean;
  if (clean.startsWith(`${activeBackgroundId}/`)) return clean;
  return `${activeBackgroundId}/${clean}`;
}

function backgroundLabel(backgroundId) {
  const id = backgroundId || activeBackgroundId;
  const entry = labelsData && labelsData.backgrounds && labelsData.backgrounds[id];
  if (entry && entry.label) return entry.label;
  if (entry && entry.short_label) return entry.short_label;
  return id || "default";
}

function formatTissueIdLabel(tissueId) {
  const raw = String(tissueId || "");
  if (!raw) return "";
  if (raw === "combined") return "Combined (All Tissues)";
  const leaf = raw.includes("_") ? raw.slice(raw.lastIndexOf("_") + 1) : raw;
  return (
    leaf
      .replace(/-/g, " ")
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/\s+/g, " ")
      .trim() || raw
  );
}

function tissueLabel(tissueId, backgroundId) {
  const bg = backgroundId || activeBackgroundId;
  const key = bg ? `${bg}/${tissueId}` : tissueId;
  const entry = labelsData && labelsData.tissues && (labelsData.tissues[key] || labelsData.tissues[tissueId]);
  if (entry && entry.label) return entry.label;
  return formatTissueIdLabel(tissueId);
}

async function fetchJSON(path, options) {
  const url = `${DATA_BASE_URL}/${path}`;
  let res;
  try {
    res = await fetch(url, options);
  } catch (networkErr) {
    throw new Error(`Network error fetching ${url}: ${networkErr.message}`);
  }
  if (!res.ok) {
    throw new Error(`Fetch failed (${res.status} ${res.statusText}): ${url}`);
  }
  return res.json();
}

async function fetchCatalogJSON(path, options) {
  return fetchJSON(catalogDataPath(path), options);
}

function pathwaySliceSlugs(pathwayId) {
  const slugs = [];
  const add = (s) => {
    if (s && !slugs.includes(s)) slugs.push(s);
  };
  add(pathwayId);
  if (pathwayId && pathwayId.startsWith("Pathway.")) {
    add(pathwayId.slice("Pathway.".length));
  } else if (pathwayId) {
    add(`Pathway.${pathwayId}`);
  }
  return slugs;
}

async function fetchPathwaySlice(tissueId, pathwayId) {
  let lastErr;
  for (const slug of pathwaySliceSlugs(pathwayId)) {
    try {
      return await fetchCatalogJSON(`${tissueId}/pathways/${slug}.json`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

function parquetApiPathwayNames(pathwayName) {
  const names = [];
  const add = (s) => {
    if (s && !names.includes(s)) names.push(s);
  };
  add(pathwayName);
  if (pathwayName && pathwayName.startsWith("Pathway.")) {
    add(pathwayName.slice("Pathway.".length));
  } else if (pathwayName) {
    add(`Pathway.${pathwayName}`);
  }
  return names;
}

/** Prefer the no-prefix form the Space catalog uses. */
function parquetQueryName(pathwayName) {
  if (pathwayName && pathwayName.startsWith("Pathway.")) {
    return pathwayName.slice("Pathway.".length);
  }
  return pathwayName;
}

function resolveCatalogPathwayName(name) {
  if (!name) return name;
  if (pathwayByName.has(name)) {
    const entry = pathwayByName.get(name);
    return (entry && entry.pathway_name) || name;
  }
  for (const alias of parquetApiPathwayNames(name)) {
    if (pathwayByName.has(alias)) {
      const entry = pathwayByName.get(alias);
      return (entry && entry.pathway_name) || alias;
    }
  }
  return name;
}

async function fetchParquetBatch({ tissueIds, pathways, topN, corr, fdr, induced = false }) {
  if (!PARQUET_API_URL) {
    throw new Error("PARQUET_API_URL is not configured in config.js");
  }
  const tissues = Array.isArray(tissueIds) ? tissueIds.slice() : [tissueIds];
  const top = Math.max(0, topN | 0);
  const body = {
    tissues,
    pathways: pathways.map(parquetQueryName).filter(Boolean),
    top_n: top,
    corr: Number(corr),
    fdr: Number(fdr),
    // Space: induced=true or top_n<=0 → edges among pathways only (no neighbor expansion).
    induced: Boolean(induced) || top <= 0,
  };
  if (!body.pathways.length) {
    return { source: "parquet", tissues, pathways: [], results: [] };
  }
  let res;
  try {
    res = await fetch(PARQUET_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    });
  } catch (networkErr) {
    throw new Error(`Network error calling parquet API: ${networkErr.message}`);
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Parquet API failed (${res.status} ${res.statusText}): ${text.slice(0, 240)}`);
  }
  const data = await res.json();
  if (!data || !Array.isArray(data.results)) {
    throw new Error("Parquet API response missing results[]");
  }
  if (
    data.results.length === 1 &&
    data.results[0] &&
    data.results[0].error &&
    Object.keys(data.results[0]).length <= 3
  ) {
    throw new Error(`Parquet API error: ${data.results[0].error}`);
  }
  return data;
}

function readOverlapCoefficient(rec) {
  if (!rec) return null;
  const v = Number(rec.overlap_coefficient ?? rec.Overlap_Coefficient ?? rec.overlapCoefficient);
  return Number.isFinite(v) ? v : null;
}

function readJaccardIndex(rec) {
  if (!rec) return null;
  const v = Number(rec.jaccard_index ?? rec.Jaccard_Index ?? rec.jaccardIndex);
  return Number.isFinite(v) ? v : null;
}

function withGeneSetMetrics(edge, rec) {
  if (!edge) return edge;
  const oc = readOverlapCoefficient(rec);
  const ji = readJaccardIndex(rec);
  if (oc != null && edge.overlap_coefficient == null) edge.overlap_coefficient = oc;
  if (ji != null && edge.jaccard_index == null) edge.jaccard_index = ji;
  return edge;
}

function apiRowToEdgeFields(row) {
  const edge = {
    correlation: Number(row.correlation),
  };
  if (pColumn && row[pColumn] != null) edge[pColumn] = row[pColumn];
  else if (row.neg_log10_p_value != null) edge.neg_log10_p_value = row.neg_log10_p_value;
  else if (row.p_value != null) edge.p_value = row.p_value;
  if (fdrColumn && row[fdrColumn] != null) edge[fdrColumn] = row[fdrColumn];
  else if (row.neg_log10_fdr != null) edge.neg_log10_fdr = row.neg_log10_fdr;
  else if (row.fdr != null) edge.fdr = row.fdr;
  return withGeneSetMetrics(edge, row);
}

function partnerFromParquetRow(row, queryPathway) {
  if (row.partner) return row.partner;
  const q = queryPathway || row.query_pathway;
  const a = row.pathway_a;
  const b = row.pathway_b;
  if (q && a === q) return b;
  if (q && b === q) return a;
  if (b && !a) return b; // json-batch style
  return b || a || null;
}

function upsertNeighborhoodEdge(bySeed, fromName, toName, fields) {
  if (!bySeed.has(fromName) || !toName || fromName === toName) return;
  if (parquetApiPathwayNames(fromName).includes(toName)) return;
  const bucket = bySeed.get(fromName);
  const prev = bucket.get(toName);
  if (!prev || Math.abs(fields.correlation) > Math.abs(prev.correlation)) {
    bucket.set(toName, { pathway_b: toName, ...fields });
  }
}

/**
 * Group multi-pathway parquet rows into JSON-slice-style neighborhoods.
 * Induced API rows are undirected (one row per pair); both endpoints get an
 * edge when both are in seedNames so seedSlices / Across match JSON.
 */
function neighborhoodsFromParquetResults(results, seedNames, tissueId) {
  const aliasToSeed = new Map();
  for (const seed of seedNames) {
    for (const alias of parquetApiPathwayNames(seed)) {
      aliasToSeed.set(alias, seed);
      aliasToSeed.set(parquetQueryName(alias), seed);
    }
  }
  const bySeed = new Map(); // seed -> Map(partner -> edge)
  for (const seed of seedNames) bySeed.set(seed, new Map());

  for (const row of results || []) {
    if (!row || row.error) continue;
    if (tissueId && row.tissue && row.tissue !== tissueId) continue;
    const q = row.query_pathway;
    let seed = aliasToSeed.get(q) || aliasToSeed.get(parquetQueryName(q));
    const partnerRaw = partnerFromParquetRow(row, q);
    const fields = apiRowToEdgeFields(row);

    if (!seed) {
      const a = resolveCatalogPathwayName(row.pathway_a);
      const b = resolveCatalogPathwayName(row.pathway_b || partnerRaw);
      if (bySeed.has(a) && bySeed.has(b)) {
        upsertNeighborhoodEdge(bySeed, a, b, fields);
        upsertNeighborhoodEdge(bySeed, b, a, fields);
        continue;
      }
      if (bySeed.has(a) && b) {
        upsertNeighborhoodEdge(bySeed, a, b, fields);
        continue;
      }
      if (bySeed.has(b) && a) {
        upsertNeighborhoodEdge(bySeed, b, a, fields);
        continue;
      }
      continue;
    }
    if (!partnerRaw) continue;
    const partner = resolveCatalogPathwayName(partnerRaw);
    upsertNeighborhoodEdge(bySeed, seed, partner, fields);
    if (bySeed.has(partner)) {
      upsertNeighborhoodEdge(bySeed, partner, seed, fields);
    }
  }

  const out = new Map();
  for (const [seed, partners] of bySeed) {
    out.set(
      seed,
      Array.from(partners.values()).sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation))
    );
  }
  return out;
}
