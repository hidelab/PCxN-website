"use strict";
/* Over-representation statistics and gene-list/score parsing for pathway lookup. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

// ---------- From genes: ORA over the current collection, then add as seeds ----------
const logFactCache = [0];
function logFact(n) {
  if (n < 0) return Number.NEGATIVE_INFINITY;
  for (let i = logFactCache.length; i <= n; i++) {
    logFactCache[i] = logFactCache[i - 1] + Math.log(i);
  }
  return logFactCache[n];
}
function logChoose(n, k) {
  if (k < 0 || k > n) return Number.NEGATIVE_INFINITY;
  return logFact(n) - logFact(k) - logFact(n - k);
}
function logAddExp(a, b) {
  if (a === Number.NEGATIVE_INFINITY) return b;
  if (b === Number.NEGATIVE_INFINITY) return a;
  const m = Math.max(a, b);
  return m + Math.log(Math.exp(a - m) + Math.exp(b - m));
}
function hypergeomUpper(k, n, K, N) {
  if (k <= 0) return 1;
  if (n <= 0 || N <= 0 || k > n || k > K) return 0;
  const logDen = logChoose(N, n);
  if (!Number.isFinite(logDen)) return 0;
  let logSum = Number.NEGATIVE_INFINITY;
  const maxI = Math.min(n, K);
  for (let i = k; i <= maxI; i++) {
    const logTerm = logChoose(K, i) + logChoose(N - K, n - i) - logDen;
    if (Number.isFinite(logTerm)) logSum = logAddExp(logSum, logTerm);
  }
  if (logSum === Number.NEGATIVE_INFINITY) return 0;
  const p = Math.exp(logSum);
  return p > 1 ? 1 : p;
}
function bhAdjust(pvals) {
  const m = pvals.length;
  const q = new Array(m);
  if (m === 0) return q;
  const order = pvals.map((_, i) => i).sort((a, b) => pvals[a] - pvals[b]);
  let minQ = 1;
  for (let rank = m; rank >= 1; rank -= 1) {
    const i = order[rank - 1];
    minQ = Math.min(minQ, (pvals[i] * m) / rank);
    q[i] = minQ;
  }
  return q;
}
function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
  return sign * y;
}

function standardNormalCdf(z) {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

function twoSidedNormalP(z) {
  if (!Number.isFinite(z)) return 1;
  const p = 2 * (1 - standardNormalCdf(Math.abs(z)));
  if (p < 0) return 0;
  if (p > 1) return 1;
  return p;
}

function parseGeneScores(text) {
  const sums = new Map();
  const counts = new Map();
  const symbols = new Map();
  let nRows = 0;
  let nSkipped = 0;
  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    let parts;
    if (line.includes("\t")) parts = line.split("\t");
    else if (line.includes(",")) parts = line.split(",");
    else parts = line.split(/\s+/);
    parts = parts.map((p) => p.trim()).filter((p) => p !== "");
    if (parts.length < 2) {
      nSkipped += 1;
      continue;
    }
    const gene = parts[0].replace(/^["']|["']$/g, "");
    let score = Number(parts[1]);
    if (!Number.isFinite(score) && parts.length > 2) {
      for (let i = parts.length - 1; i >= 1; i -= 1) {
        const n = Number(parts[i]);
        if (Number.isFinite(n)) {
          score = n;
          break;
        }
      }
    }
    if (!gene || !Number.isFinite(score)) {
      nSkipped += 1;
      continue;
    }
    const key = gene.toUpperCase();
    nRows += 1;
    sums.set(key, (sums.get(key) || 0) + score);
    counts.set(key, (counts.get(key) || 0) + 1);
    if (!symbols.has(key)) symbols.set(key, gene);
  }
  const scores = new Map();
  let nDupes = 0;
  for (const [key, sum] of sums) {
    const n = counts.get(key) || 1;
    if (n > 1) nDupes += 1;
    scores.set(key, { symbol: symbols.get(key) || key, score: sum / n, key });
  }
  return { scores, nRows, nDupes, nSkipped };
}

function averageRanks(items) {
  const sorted = [...items].sort((a, b) => a.value - b.value);
  const rankByKey = new Map();
  const tieSizes = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i + 1;
    while (j < sorted.length && sorted[j].value === sorted[i].value) j += 1;
    const avgRank = (i + 1 + j) / 2;
    const t = j - i;
    if (t > 1) tieSizes.push(t);
    for (let k = i; k < j; k += 1) rankByKey.set(sorted[k].key, avgRank);
    i = j;
  }
  return { rankByKey, tieSizes, n: sorted.length };
}

function collectionMembershipUniverse() {
  const membershipPathways = (geneMembership && geneMembership.pathways) || {};
  const entrezToSymbol = (geneMembership && geneMembership.entrez_to_symbol) || {};
  const tested = [];
  const universe = new Set();
  const entrezUniverse = new Set();
  let skippedNoMembership = 0;
  for (const p of pathwayIndexData.pathways || []) {
    if (!pathwayMatchesCollection(p)) continue;
    const rec = membershipPathways[p.pathway_name];
    if (!rec) {
      skippedNoMembership += 1;
      continue;
    }
    const geneSet = new Set();
    for (const g of rec.genes || []) {
      const symbol = geneRecordSymbol(g);
      const entrez = geneRecordEntrez(g);
      if (symbol) {
        const key = symbol.toUpperCase();
        geneSet.add(key);
        universe.add(key);
      } else if (entrez) {
        geneSet.add(String(entrez));
      }
      if (entrez) {
        entrezUniverse.add(String(entrez));
        universe.add(String(entrez));
      }
    }
    tested.push({ p, rec, geneSet });
  }
  return { tested, universe, entrezUniverse, entrezToSymbol, skippedNoMembership };
}

function resolveScoreKey(token, universe, entrezToSymbol, entrezUniverse) {
  const upper = String(token || "").toUpperCase();
  if (/^\d+$/.test(token)) {
    const symbol = entrezToSymbol[token];
    if (symbol && universe.has(String(symbol).toUpperCase())) return String(symbol).toUpperCase();
    if (entrezUniverse.has(token) || universe.has(token)) return symbol ? String(symbol).toUpperCase() : token;
    return "";
  }
  if (universe.has(upper)) return upper;
  return "";
}

function scoreFromGeneRanks(scoreMap) {
  const { tested, universe, entrezUniverse, entrezToSymbol, skippedNoMembership } = collectionMembershipUniverse();
  const recognized = [];
  const unrecognized = [];
  const seen = new Set();
  const rankedItems = [];
  for (const rec of scoreMap.values()) {
    const key = resolveScoreKey(rec.symbol, universe, entrezToSymbol, entrezUniverse)
      || resolveScoreKey(rec.key, universe, entrezToSymbol, entrezUniverse);
    if (!key) {
      unrecognized.push(rec.symbol);
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);
    recognized.push(rec.symbol);
    rankedItems.push({ key, value: rec.score, symbol: rec.symbol });
  }
  const ranked = averageRanks(rankedItems);
  const N = ranked.n;
  const tieCorr = N < 2 ? 0 : ranked.tieSizes.reduce((s, t) => s + (t * t * t - t), 0) / (N * (N - 1));
  const rows = [];
  for (const t of tested) {
    let n1 = 0;
    let r1 = 0;
    for (const g of t.geneSet) {
      const rank = ranked.rankByKey.get(g);
      if (rank == null) continue;
      n1 += 1;
      r1 += rank;
    }
    const n2 = N - n1;
    if (n1 < 2 || n2 < 2) continue;
    const U = r1 - (n1 * (n1 + 1)) / 2;
    const auc = U / (n1 * n2);
    const mu = (n1 * n2) / 2;
    const sigma2 = ((n1 * n2) / 12) * (N + 1 - tieCorr);
    const z = sigma2 > 0 ? (U - mu) / Math.sqrt(sigma2) : 0;
    rows.push({
      name: t.p.pathway_name,
      size: t.rec.size || t.geneSet.size,
      n1,
      n2,
      overlap: n1,
      auc,
      z,
      pval: twoSidedNormalP(z),
    });
  }
  const qvals = bhAdjust(rows.map((r) => r.pval));
  rows.forEach((r, i) => {
    r.q = qvals[i];
  });
  rows.sort((a, b) => a.q - b.q || Math.abs(b.z) - Math.abs(a.z));
  return {
    rows,
    recognized,
    unrecognized,
    universeSize: N,
    skippedNoMembership,
    tested: tested.length,
    uploaded: scoreMap.size,
  };
}

function clearScoreOverlay() {
  pathwayScoreByName = new Map();
  scoreOverlayActive = false;
  scoreOverlayMeta = null;
  if (scoreLegendNote) scoreLegendNote.hidden = true;
}

function applyScoreOverlayRows(rows, meta) {
  pathwayScoreByName = new Map();
  for (const row of rows) pathwayScoreByName.set(row.name, row);
  scoreOverlayActive = rows.length > 0;
  scoreOverlayMeta = meta || null;
  if (scoreLegendNote) scoreLegendNote.hidden = !scoreOverlayActive;
}

function pathwayScoreRecord(name) {
  if (!scoreOverlayActive) return null;
  return pathwayScoreByName.get(name) || null;
}

function scoreIsCalled(rec) {
  if (!rec || !Number.isFinite(rec.z) || !Number.isFinite(rec.auc)) return false;
  if (Math.abs(rec.z) < SCORE_Z_DEAD) return false;
  if (rec.auc > SCORE_AUC_DEAD_LO && rec.auc < SCORE_AUC_DEAD_HI) return false;
  return true;
}

function formatAuc(value) {
  if (!Number.isFinite(value)) return "";
  return value.toFixed(2);
}

function formatZ(value) {
  if (!Number.isFinite(value)) return "";
  const n = value.toFixed(2);
  return value > 0 ? `+${n}` : n;
}

function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ar = (pa >> 16) & 255;
  const ag = (pa >> 8) & 255;
  const ab = pa & 255;
  const br = (pb >> 16) & 255;
  const bg = (pb >> 8) & 255;
  const bb = pb & 255;
  const u = Math.min(1, Math.max(0, t));
  const r = Math.round(ar + (br - ar) * u);
  const g = Math.round(ag + (bg - ag) * u);
  const bl = Math.round(ab + (bb - ab) * u);
  return `#${[r, g, bl].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

function aucToColor(auc) {
  const capped = Math.min(SCORE_AUC_HI, Math.max(SCORE_AUC_LO, auc));
  const mid = 0.5;
  if (capped <= mid) {
    const t = (capped - SCORE_AUC_LO) / (mid - SCORE_AUC_LO);
    return mixHex(SCORE_DOWN_COLOR, SCORE_MID_COLOR, t);
  }
  const t = (capped - mid) / (SCORE_AUC_HI - mid);
  return mixHex(SCORE_MID_COLOR, SCORE_UP_COLOR, t);
}

function edgeConcordanceStyle(correlation, sourceName, targetName) {
  if (!scoreOverlayActive) return "solid";
  const a = pathwayScoreRecord(sourceName);
  const b = pathwayScoreRecord(targetName);
  if (!scoreIsCalled(a) || !scoreIsCalled(b)) return "solid";
  const prod = Math.sign(a.z) * Math.sign(b.z);
  const rs = Math.sign(correlation);
  if (prod === 0 || rs === 0) return "solid";
  return prod === rs ? "solid" : "dashed";
}

function parseGeneTokens(text) {
  const tokens = [];
  const seen = new Set();
  for (const raw of (text || "").split(/[\n,;]+/)) {
    const token = raw.trim();
    if (!token) continue;
    const key = token.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tokens.push(token);
  }
  return tokens;
}
function formatQValue(value) {
  if (!Number.isFinite(value)) return "";
  if (value === 0) return "0";
  return value.toExponential(2);
}
