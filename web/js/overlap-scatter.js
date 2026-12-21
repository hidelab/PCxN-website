"use strict";
/* Overlap vs co-activity scatter plot. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

// ---------- Overlap vs co-activity scatter (per pathway as seed) ----------
let overlapDialogPathway = "";
let overlapSliceCache = new Map(); // `${tissueId}|${pathwayName}` -> edges[]
let pathwayGeneSetsCache = null;
let lastOverlapPlot = null;

function overlapPlotTissueId() {
  if (activeTissueId && activeTissueId !== ACROSS_SCOPE_ID) return activeTissueId;
  const ids = (lastQuery && lastQuery.tissueIds) || [];
  return ids.find((id) => id !== "combined") || ids[0] || null;
}

function pathwayGeneKeySet(pathwayName) {
  const set = new Set();
  for (const g of pathwayGeneRecords(pathwayName)) {
    const entrez = geneRecordEntrez(g);
    if (entrez) set.add(String(entrez));
    else {
      const symbol = geneRecordSymbol(g);
      if (symbol) set.add(symbol.toUpperCase());
    }
  }
  return set;
}

function ensurePathwayGeneSets() {
  if (pathwayGeneSetsCache) return pathwayGeneSetsCache;
  pathwayGeneSetsCache = new Map();
  const map = (geneMembership && geneMembership.pathways) || {};
  for (const name of Object.keys(map)) {
    pathwayGeneSetsCache.set(name, pathwayGeneKeySet(name));
  }
  return pathwayGeneSetsCache;
}

function overlapCoefficient(a, b) {
  if (!a || !b || !a.size || !b.size) return 0;
  let inter = 0;
  const smaller = a.size <= b.size ? a : b;
  const larger = a.size <= b.size ? b : a;
  for (const x of smaller) {
    if (larger.has(x)) inter += 1;
  }
  return inter / Math.min(a.size, b.size);
}

async function loadPathwayPartnerEdges(pathwayName, tissueId) {
  const cache = tissueResults[tissueId];
  if (cache && cache.seedSlices && Array.isArray(cache.seedSlices[pathwayName])) {
    return cache.seedSlices[pathwayName];
  }
  const key = `${tissueId}|${pathwayName}`;
  if (overlapSliceCache.has(key)) return overlapSliceCache.get(key);
  const entry = pathwayByName.get(pathwayName);
  if (!entry) throw new Error("Pathway not found in the catalog index.");
  const data = await fetchPathwaySlice(tissueId, entry.pathway_id);
  const edges = Array.isArray(data.edges) ? data.edges : [];
  overlapSliceCache.set(key, edges);
  return edges;
}

function buildOverlapScatterPoints(seedName, edges) {
  const geneSets = ensurePathwayGeneSets();
  const seedSet = geneSets.get(seedName) || pathwayGeneKeySet(seedName);
  const points = [];
  for (const e of edges || []) {
    const partner = e.pathway_b;
    if (!partner || partner === seedName) continue;
    const otherSet = geneSets.get(partner) || pathwayGeneKeySet(partner);
    const stored = readOverlapCoefficient(e);
    const overlap = stored != null ? stored : overlapCoefficient(seedSet, otherSet);
    const r = Number(e.correlation);
    if (!Number.isFinite(r)) continue;
    points.push({
      name: partner,
      label: acrossShortName(partner),
      overlap,
      r,
      jaccard: readJaccardIndex(e),
      seedSize: seedSet.size,
      otherSize: otherSet.size,
      overlapSource: stored != null ? "stored" : "computed",
    });
  }
  return { points, seedSize: seedSet.size };
}

function pickOverlapHighlights(points, seedName) {
  const linked = new Set((connectionsFor(seedName) || []).map((row) => row.name));
  if (!linked.size) return [];
  const hits = points
    .filter((p) => linked.has(p.name))
    .map((p) => ({ ...p, kind: "linked" }))
    .sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
  // Label the strongest links; keep marking all linked points below.
  const labelCap = 12;
  return hits.map((p, i) => ({ ...p, labelPoint: i < labelCap }));
}

function fitOverlapLabel(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = "…";
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = `${text.slice(0, mid).trim()}${ellipsis}`;
    if (ctx.measureText(candidate).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? `${text.slice(0, lo).trim()}${ellipsis}` : ellipsis;
}

function renderOverlapScatter(canvas, seedName, tissueId, points, highlights) {
  const cssW = 900;
  const cssH = 600;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Axis gutters only — pathway callouts stay inside the plot frame.
  const pad = { left: 72, right: 24, top: 58, bottom: 48 };
  const plotW = cssW - pad.left - pad.right;
  const plotH = cssH - pad.top - pad.bottom;
  const plotLeft = pad.left;
  const plotRight = pad.left + plotW;
  const plotTop = pad.top;
  const plotBottom = pad.top + plotH;
  let minR = 0;
  let maxR = 0;
  for (const p of points) {
    minR = Math.min(minR, p.r);
    maxR = Math.max(maxR, p.r);
  }
  const yPad = Math.max(0.05, (maxR - minR) * 0.08);
  minR -= yPad;
  maxR += yPad;
  const xMax = 1;

  function xOf(overlap) {
    return plotLeft + (Math.max(0, Math.min(1, overlap)) / xMax) * plotW;
  }
  function yOf(r) {
    return plotTop + ((maxR - r) / (maxR - minR || 1)) * plotH;
  }

  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, cssW, cssH);

  const shortSeed = acrossShortName(seedName);
  ctx.fillStyle = "#111";
  ctx.font = "bold 14px Arial, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(
    fitOverlapLabel(ctx, `Overlap vs co-activity: ${shortSeed}`, cssW - 32),
    16,
    22
  );
  ctx.font = "12px Arial, sans-serif";
  ctx.fillStyle = "#444";
  ctx.fillText("Highlighted points are partners linked in the current network graph", 16, 40);

  ctx.strokeStyle = "#bbb";
  ctx.lineWidth = 1;
  ctx.strokeRect(plotLeft + 0.5, plotTop + 0.5, plotW - 1, plotH - 1);

  const zeroY = yOf(0);
  if (zeroY >= plotTop && zeroY <= plotBottom) {
    ctx.strokeStyle = "#888";
    ctx.beginPath();
    ctx.moveTo(plotLeft, zeroY);
    ctx.lineTo(plotRight, zeroY);
    ctx.stroke();
  }

  ctx.fillStyle = "#444";
  ctx.font = "11px Arial, sans-serif";
  ctx.textAlign = "center";
  for (let i = 0; i <= 5; i += 1) {
    const v = i / 5;
    const x = xOf(v);
    ctx.strokeStyle = "#ddd";
    ctx.beginPath();
    ctx.moveTo(x, plotTop);
    ctx.lineTo(x, plotBottom);
    ctx.stroke();
    ctx.fillStyle = "#444";
    ctx.fillText(v.toFixed(1), x, plotBottom + 18);
  }
  ctx.textAlign = "right";
  const yTicks = 5;
  for (let i = 0; i <= yTicks; i += 1) {
    const r = minR + ((maxR - minR) * i) / yTicks;
    const y = yOf(r);
    ctx.strokeStyle = "#ddd";
    ctx.beginPath();
    ctx.moveTo(plotLeft, y);
    ctx.lineTo(plotRight, y);
    ctx.stroke();
    ctx.fillStyle = "#444";
    ctx.fillText(r.toFixed(2), plotLeft - 8, y + 3);
  }

  ctx.save();
  ctx.translate(16, plotTop + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.fillStyle = "#222";
  ctx.font = "12px Arial, sans-serif";
  ctx.fillText(
    fitOverlapLabel(ctx, `pathway co-activity r with ${shortSeed}`, plotH - 20),
    0,
    0
  );
  ctx.restore();
  ctx.textAlign = "center";
  ctx.font = "12px Arial, sans-serif";
  ctx.fillText("gene overlap with the seed (stored overlap coefficient)", plotLeft + plotW / 2, cssH - 12);

  for (const p of points) {
    const x = xOf(p.overlap);
    const y = yOf(p.r);
    ctx.fillStyle = "rgba(160,160,160,0.35)";
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const hi = highlights || [];
  for (const p of hi) {
    const x = xOf(p.overlap);
    const y = yOf(p.r);
    ctx.strokeStyle = "#0f766e";
    ctx.fillStyle = "rgba(15,118,110,0.2)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.font = "11px Arial, sans-serif";
  const innerPad = 8;
  const usedBoxes = [];
  function overlapsBox(box) {
    return usedBoxes.some(
      (b) =>
        box.x < b.x + b.w &&
        box.x + box.w > b.x &&
        box.y < b.y + b.h &&
        box.y + box.h > b.y
    );
  }

  hi.filter((p) => p.labelPoint !== false).forEach((p) => {
    const x = xOf(p.overlap);
    const y = yOf(p.r);
    const full = `${p.label} (${p.r >= 0 ? "+" : ""}${p.r.toFixed(2)})`;
    const roomRight = plotRight - innerPad - (x + 10);
    const roomLeft = x - 10 - (plotLeft + innerPad);
    const toRight = roomRight >= 90 || roomRight >= roomLeft;
    const maxW = Math.max(48, toRight ? roomRight : roomLeft);
    const label = fitOverlapLabel(ctx, full, maxW);
    const textW = ctx.measureText(label).width;
    const boxH = 14;
    const boxW = textW + 8;
    let ly = Math.max(plotTop + innerPad + 10, Math.min(plotBottom - innerPad - 4, y));
    let lx = toRight ? x + 10 : x - 10 - textW;
    lx = Math.max(plotLeft + innerPad, Math.min(plotRight - innerPad - textW, lx));

    let guard = 0;
    while (guard < 24) {
      const box = { x: lx - 2, y: ly - 10, w: boxW, h: boxH };
      if (!overlapsBox(box)) {
        usedBoxes.push(box);
        break;
      }
      ly += y <= plotTop + plotH / 2 ? 13 : -13;
      ly = Math.max(plotTop + innerPad + 10, Math.min(plotBottom - innerPad - 4, ly));
      guard += 1;
    }

    ctx.strokeStyle = "rgba(15,95,89,0.45)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(toRight ? lx - 2 : lx + textW + 2, ly - 3);
    ctx.stroke();

    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.fillRect(lx - 2, ly - 10, boxW, boxH);
    ctx.fillStyle = "#0f5f59";
    ctx.textAlign = "left";
    ctx.fillText(label, lx, ly);
  });

  const legendX = plotLeft + 10;
  const legendY = plotBottom - 28;
  ctx.fillStyle = "rgba(255,255,255,0.94)";
  ctx.fillRect(legendX - 6, legendY - 6, 168, 28);
  ctx.strokeStyle = "#ccc";
  ctx.strokeRect(legendX - 6, legendY - 6, 168, 28);
  ctx.strokeStyle = "#0f766e";
  ctx.fillStyle = "rgba(15,118,110,0.2)";
  ctx.beginPath();
  ctx.arc(legendX + 8, legendY + 8, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#333";
  ctx.textAlign = "left";
  ctx.font = "10px Arial, sans-serif";
  ctx.fillText("linked in this graph", legendX + 18, legendY + 11);
}

async function openOverlapScatter(pathwayName) {
  if (!overlapDialog || !overlapCanvas) return;
  overlapDialogPathway = pathwayName;
  const tissueId = overlapPlotTissueId();
  overlapDialogTitle.textContent = pathwayName;
  overlapDialogMeta.textContent = "Loading pathway slice…";
  const ctx = overlapCanvas.getContext("2d");
  if (ctx) {
    overlapCanvas.width = 900;
    overlapCanvas.height = 600;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 900, 600);
  }
  overlapDialog.showModal();
  if (!tissueId) {
    overlapDialogMeta.textContent = "No tissue available for this plot.";
    return;
  }
  try {
    try {
      await ensureGeneMembership();
      pathwayGeneSetsCache = null;
    } catch {
      // Membership is only a fallback when an edge lacks stored overlap.
    }
    const edges = await loadPathwayPartnerEdges(pathwayName, tissueId);
    const { points, seedSize } = buildOverlapScatterPoints(pathwayName, edges);
    if (!points.length) {
      overlapDialogMeta.textContent = `No partner edges for ${pathwayName} in ${tissueId}.`;
      lastOverlapPlot = null;
      return;
    }
    const highlights = pickOverlapHighlights(points, pathwayName);
    renderOverlapScatter(overlapCanvas, pathwayName, tissueId, points, highlights);
    lastOverlapPlot = { pathwayName, tissueId, points, highlights };
    const zeroOverlap = points.filter((p) => p.overlap <= 0.02).length;
    const storedN = points.filter((p) => p.overlapSource === "stored").length;
    const seedBit = seedSize ? ` · seed ${seedSize} genes` : "";
    const linkedBit = ` · ${highlights.length.toLocaleString()} linked in graph`;
    overlapDialogMeta.textContent = `${tissueId}${seedBit} · ${points.length.toLocaleString()} partners · ${storedN.toLocaleString()} with stored overlap · ${zeroOverlap.toLocaleString()} with overlap ≤ 0.02${linkedBit}`;
  } catch (err) {
    lastOverlapPlot = null;
    overlapDialogMeta.textContent = `Could not build the plot. ${err.message}`;
  }
}

function saveOverlapPng() {
  if (!overlapCanvas || !overlapCanvas.width) {
    showError("No overlap plot to save.");
    return;
  }
  const seed = overlapDialogPathway || "pathway";
  const safe = String(seed).replace(/[^\w.-]+/g, "_").slice(0, 60);
  const filename = `pcxn_overlap_vs_r_${safe}_${Date.now()}.png`;
  if (typeof overlapCanvas.toBlob !== "function") {
    downloadHref(overlapCanvas.toDataURL("image/png"), filename);
    return;
  }
  overlapCanvas.toBlob((blob) => {
    if (!blob) {
      showError("Could not save the plot image.");
      return;
    }
    const url = URL.createObjectURL(blob);
    downloadHref(url, filename);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, "image/png");
}

function copyConnections(name, button) {
  const rows = connectionsFor(name);
  if (rows.length === 0) {
    showError("No connections to copy for this pathway.");
    return;
  }
  const header = ["pathway", "role", "correlation", "p_value", "fdr"];
  const lines = [
    header.join("\t"),
    ...rows.map((r) =>
      [r.name, r.role, formatCorrelation(r.correlation), formatMetric(r.p), formatMetric(r.fdr)].join("\t")
    ),
  ];
  copyText(lines.join("\n"), button, "Copy");
}
