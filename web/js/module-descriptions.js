"use strict";
/* Rule-based module descriptions (part of the PCxN Explore app; classic script, shares the global scope - see
 * index.html for load order). Replaces the old "three most frequent name words" label with a one-line description
 * in the style of Genedex's moduleDescription:
 *   "{dominant source }pathways: {recurring name words}; recurring genes: {g1, g2, g3}{; across tissues}"
 * Each part is shown only when the members support it:
 *   - source:    one source database holds >= 50% of members (and more than any other source)
 *   - words:     name words found in >= 25% of members (plurals merged, see singularToken in network-style.js)
 *   - genes:     only once gene lists are loaded; genes in >= 2 members, skipping genes in > 80% of all graph pathways
 *   - across:    across-tissue scope only: "concordant across tissues" or "N sign-flip edges"
 * Every attribute also needs a minimum number of members (2; 1 for modules of fewer than 4), as in Genedex, so that
 * 2-3 member modules do not get over-specific descriptions. Thresholds come from Genedex's AD-specific rules and are
 * untested on pathway data: tune them here. PCxN co-activity has no up/down direction, so Genedex's direction part
 * is not carried over.
 *
 * The short label (graph cluster labels, heatmap) starts with the qualifying words and is filled up to
 * MODULE_DESC_MAX_TOKENS with the next most frequent words, so large modules keep an informative label while the
 * full description only claims words that pass the 25% rule.
 */

const MODULE_DESC_SOURCE_SHARE = 0.5;
const MODULE_DESC_TOKEN_SHARE = 0.25;
const MODULE_DESC_GENE_MAX_GRAPH_SHARE = 0.8;
const MODULE_DESC_MAX_TOKENS = 3;
const MODULE_DESC_MAX_GENES = 3;

function moduleDescMinCount(size) {
  return size < 4 ? 1 : 2;
}

// Shared inputs for describing every module of one graph. allNames = every pathway in the graph.
function moduleDescriptionContext(allNames, edges) {
  let geneGraphCount = null;
  if (geneMembership) {
    geneGraphCount = new Map();
    for (const name of allNames) {
      for (const symbol of pathwayGeneSymbols(name)) {
        const key = symbol.toUpperCase();
        geneGraphCount.set(key, (geneGraphCount.get(key) || 0) + 1);
      }
    }
  }
  return {
    nAll: allNames.length,
    geneGraphCount,
    edges: edges || [],
    across: isAcrossScope(),
  };
}

function moduleDominantSource(members, minCount) {
  const counts = new Map();
  for (const name of members) {
    const entry = pathwayByName.get(name);
    if (!entry || !entry.source_db) continue;
    counts.set(entry.source_db, (counts.get(entry.source_db) || 0) + 1);
  }
  const ranked = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return "";
  const [db, n] = ranked[0];
  if (ranked.length > 1 && ranked[1][1] === n) return "";
  if (n < minCount || n < MODULE_DESC_SOURCE_SHARE * members.length) return "";
  return sourceDbLabel(db);
}

// Name words ranked by how many members contain them. Returns { qualifying, label }: qualifying = words passing
// the 25% rule (for the description); label = qualifying words filled up with the next most frequent ones.
function moduleTokens(members, minCount) {
  const counts = new Map();
  for (const name of members) {
    for (const token of new Set(clusterLabelTokens(name))) counts.set(token, (counts.get(token) || 0) + 1);
  }
  const ranked = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const need = Math.max(minCount, Math.ceil(MODULE_DESC_TOKEN_SHARE * members.length));
  const qualifying = ranked
    .filter(([, n]) => n >= need)
    .slice(0, MODULE_DESC_MAX_TOKENS)
    .map(([token]) => token);
  const label = ranked.slice(0, MODULE_DESC_MAX_TOKENS).map(([token]) => token);
  return { qualifying, label };
}

function moduleRecurringGenes(members, ctx) {
  if (!ctx.geneGraphCount) return null; // gene lists not loaded
  const counts = new Map();
  for (const name of members) {
    for (const symbol of pathwayGeneSymbols(name)) {
      const key = symbol.toUpperCase();
      if (!counts.has(key)) counts.set(key, { symbol, n: 0 });
      counts.get(key).n += 1;
    }
  }
  const maxGraph = MODULE_DESC_GENE_MAX_GRAPH_SHARE * ctx.nAll;
  return Array.from(counts.entries())
    .filter(([key, g]) => g.n >= 2 && (ctx.geneGraphCount.get(key) || 0) <= maxGraph)
    .sort((a, b) => b[1].n - a[1].n || a[1].symbol.localeCompare(b[1].symbol))
    .slice(0, MODULE_DESC_MAX_GENES)
    .map(([, g]) => g.symbol);
}

function moduleAcrossText(members, ctx) {
  if (!ctx.across) return "";
  const set = new Set(members);
  let internal = 0;
  let flips = 0;
  for (const e of ctx.edges) {
    if (!set.has(e.pathway_a) || !set.has(e.pathway_b)) continue;
    internal += 1;
    if (e.signFlip) flips += 1;
  }
  if (!internal) return "";
  return flips ? `${flips} sign-flip edge${flips === 1 ? "" : "s"}` : "concordant across tissues";
}

// Returns { source, tokens, genes (null = gene lists not loaded), across, text, short }.
// text = full one-line description; short = compact label for the graph and heatmap.
function moduleDescription(members, ctx) {
  const minCount = moduleDescMinCount(members.length);
  const source = moduleDominantSource(members, minCount);
  const words = moduleTokens(members, minCount);
  const tokens = words.qualifying;
  const genes = moduleRecurringGenes(members, ctx);
  const across = moduleAcrossText(members, ctx);

  const lead = source;
  const parts = [];
  if (tokens.length) parts.push(`${lead ? `${lead} pathways` : "Pathways"}: ${tokens.join(", ")}`);
  else if (lead) parts.push(`${lead} pathways`);
  if (genes && genes.length) parts.push(`recurring genes: ${genes.join(", ")}`);
  if (across) parts.push(across);
  const text = parts.join("; ");

  const short = words.label.join(" ");
  return { source, tokens, genes, across, text: text || short, short };
}

// Adds desc (full text) and shortDesc to each cluster of a clustering result, in place.
function annotateClusterDescriptions(clusters, allNames, edges) {
  if (!clusters.length) return;
  const ctx = moduleDescriptionContext(allNames, edges);
  for (const c of clusters) {
    const d = moduleDescription(c.members, ctx);
    c.description = d;
    c.desc = d.text;
    c.shortDesc = d.short;
  }
}
