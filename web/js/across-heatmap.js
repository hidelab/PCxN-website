"use strict";
/* Across-tissue heatmap and per-tissue heatmap. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

function clampAcrossK(value) {
  const n = parseInt(value, 10);
  if (!Number.isFinite(n)) return ACROSS_K_DEFAULT;
  return Math.min(ACROSS_K_MAX, Math.max(ACROSS_K_MIN, n));
}

function normalizeAcrossRowMode(value) {
  return value === ACROSS_ROW_REPEAT ? ACROSS_ROW_REPEAT : ACROSS_ROW_UNIQUE;
}

function syncAcrossRowToggleButtons() {
  document.querySelectorAll(".across-row-toggle").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.acrossRows === acrossRowMode ? "true" : "false");
  });
}

function setAcrossRowMode(mode) {
  acrossRowMode = normalizeAcrossRowMode(mode);
  syncAcrossRowToggleButtons();
  writeUrlState();
  if (isAcrossScope() && activeTab === "heatmap") renderAcrossHeatmap();
}

function acrossViewAvailable() {
  const ids = lastQuery && Array.isArray(lastQuery.tissueIds) ? lastQuery.tissueIds : [];
  if (ids.length < 2) return false;
  return ids.some((id) => {
    const cache = tissueResults[id];
    return Boolean(cache && cache.status === "ok" && cache.seedSlices && Object.keys(cache.seedSlices).length);
  });
}

function updateAcrossTabEnabled() {
  if (!tissueTabList) return;
  const btn = tissueTabList.querySelector(`.tissue-tab[data-tissue="${ACROSS_SCOPE_ID}"]`);
  if (!btn) return;
  const ok = acrossViewAvailable();
  btn.setAttribute("aria-disabled", ok ? "false" : "true");
  btn.title = ok
    ? "Compare selected tissues on one network and heatmap"
    : "Needs two or more tissues with loaded results";
}

function queryMemberNames() {
  const names = new Set();
  const list = lastQuery && lastQuery.groups ? lastQuery.groups : [];
  for (const g of list) {
    for (const name of g.pathways || []) names.add(name);
  }
  return names;
}

function acrossColumnIds() {
  const ids = lastQuery && Array.isArray(lastQuery.tissueIds) ? lastQuery.tissueIds.slice() : selectedTissueIds();
  const ordered = orderedTissueIds(ids);
  const rest = ordered.filter((id) => id !== "combined");
  return ordered.includes("combined") || ids.includes("combined") ? rest.concat("combined") : rest;
}

function formatAcrossTissueLabel(id) {
  if (id === "combined") return "Pooled (all tissues)";
  return String(id || "").replace(/_/g, " ");
}

function acrossShortName(name) {
  const labeled = pathwayLabel(name);
  if (labeled && labeled !== name) return labeled;
  let s = String(name || "");
  s = s.replace(/^Pathway\./, "");
  s = s.replace(/^(REACTOME|BIOCARTA|WIKIPATHWAYS|PID|KEGG_MEDICUS_REFERENCE|KEGG)_/, "");
  return s.replace(/_/g, " ");
}

function acrossRowDisplay(name) {
  const labeled = pathwayLabel(name);
  if (labeled && labeled !== name) return labeled;
  const raw = String(name || "");
  return fullNodeNames ? raw.replace(/_/g, " ") : acrossShortName(raw);
}

function mixRgb(a, b, t) {
  const u = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * u),
    Math.round(a[1] + (b[1] - a[1]) * u),
    Math.round(a[2] + (b[2] - a[2]) * u),
  ];
}

function rgbCss(rgb) {
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

function acrossCorrFill(r, maxAbs) {
  if (maxAbs <= 0 || r == null || !Number.isFinite(r)) return ACROSS_NS_FILL;
  const t = Math.max(-1, Math.min(1, r / maxAbs));
  const rgb = t >= 0 ? mixRgb(ACROSS_ZERO, ACROSS_POS, t) : mixRgb(ACROSS_ZERO, ACROSS_NEG, -t);
  return rgbCss(rgb);
}

function indexSeedNeighborScores(seedSlices, queryNames) {
  const byNeighbor = new Map();
  for (const edges of Object.values(seedSlices || {})) {
    if (!Array.isArray(edges)) continue;
    for (const e of edges) {
      if (!e || queryNames.has(e.pathway_b)) continue;
      const score = Math.abs(e.correlation);
      const prev = byNeighbor.get(e.pathway_b);
      if (prev === undefined || score > prev.score) {
        byNeighbor.set(e.pathway_b, {
          pathway_b: e.pathway_b,
          correlation: e.correlation,
          score,
          [pColumn]: e[pColumn],
          [fdrColumn]: e[fdrColumn],
        });
      }
    }
  }
  return byNeighbor;
}

function acrossCorrOk(abs, corrCutOff, tissueId) {
  const cache = tissueResults[tissueId];
  const inclusive = Boolean(cache && cache.corrInclusive && !corrManuallyAdjusted);
  return inclusive ? abs + 1e-12 >= corrCutOff : abs > corrCutOff;
}

function buildAcrossTissueMatrix() {
  const k = clampAcrossK(acrossK);
  const fdrCutOff = INTERNAL_FDR_CUTOFF;
  const corrCutOff = parseFloat(corrSlider.value) || 0;
  const queryNames = queryMemberNames();
  const columns = acrossColumnIds();
  const colMeta = columns.map((tissueId) => {
    const cache = tissueResults[tissueId];
    if (!cache || cache.status !== "ok") {
      return {
        tissueId,
        empty: true,
        annotation: cache && cache.errorMessage ? "query failed" : "no significant edges",
        index: new Map(),
      };
    }
    const index = indexSeedNeighborScores(cache.seedSlices, queryNames);
    let nSig = 0;
    for (const rec of index.values()) {
      if (passesFdrCutoff(rec, fdrCutOff)) nSig += 1;
    }
    return {
      tissueId,
      empty: nSig === 0,
      annotation: nSig === 0 ? "no significant edges" : "",
      index,
    };
  });

  const repeat = acrossRowMode === ACROSS_ROW_REPEAT;
  const topInByName = new Map();
  const seen = new Set();
  const groups = [];
  for (const col of colMeta) {
    if (col.empty) continue;
    const candidates = [];
    for (const rec of col.index.values()) {
      if (!passesFdrCutoff(rec, fdrCutOff)) continue;
      if (!acrossCorrOk(rec.score, corrCutOff, col.tissueId)) continue;
      candidates.push(rec);
    }
    candidates.sort((a, b) => b.score - a.score || String(a.pathway_b).localeCompare(String(b.pathway_b)));
    candidates.slice(0, k).forEach((rec, i) => {
      const name = rec.pathway_b;
      if (!topInByName.has(name)) topInByName.set(name, []);
      topInByName.get(name).push({ tissueId: col.tissueId, rank: i + 1 });
    });
    const names = [];
    for (let i = 0; i < candidates.length; i += 1) {
      if (names.length >= k) break;
      const name = candidates[i].pathway_b;
      if (!repeat && seen.has(name)) continue;
      if (!repeat) seen.add(name);
      names.push({ name, rank: i + 1 });
    }
    if (names.length) groups.push({ tissueId: col.tissueId, names });
  }

  const rows = [];
  for (const g of groups) {
    for (const item of g.names) {
      rows.push({
        name: item.name,
        groupTissue: g.tissueId,
        rank: item.rank,
        topIn: topInByName.get(item.name) || [],
      });
    }
  }

  let maxAbs = 0;
  const cells = rows.map((row) =>
    colMeta.map((col) => {
      const rec = col.index.get(row.name);
      if (!rec) return { r: null, sig: false };
      const sig = passesFdrCutoff(rec, fdrCutOff);
      if (sig) maxAbs = Math.max(maxAbs, Math.abs(rec.correlation));
      return { r: rec.correlation, sig, rec };
    })
  );

  return { columns, colMeta, groups, rows, cells, maxAbs, k, fdrCutOff, corrCutOff, rowMode: acrossRowMode };
}

function sizeAcrossCanvas(canvas, cssW, cssH) {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(cssW * dpr));
  canvas.height = Math.max(1, Math.round(cssH * dpr));
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function wrapAcrossLabel(ctx, text, maxWidth, maxLines) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(test).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = kept[maxLines - 1];
  kept[maxLines - 1] = last.length > 3 ? `${last.replace(/…$/, "").slice(0, Math.max(3, last.length - 1))}…` : `${last}…`;
  return kept;
}

function bindAcrossHover() {
  const canvas = el("acrossHeatmap");
  if (!canvas || acrossHoverBound) return;
  acrossHoverBound = true;
  canvas.addEventListener("mousemove", (evt) => {
    if (!acrossTooltip) return;
    const rect = canvas.getBoundingClientRect();
    const x = evt.clientX - rect.left;
    const y = evt.clientY - rect.top;
    const hit = acrossHitCells.find((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
    if (!hit) {
      acrossTooltip.hidden = true;
      return;
    }
    const fdrText = hit.cell && hit.cell.rec ? formatMetric(hit.cell.rec[fdrColumn]) : "";
    const rText = hit.cell && hit.cell.sig && typeof hit.cell.r === "number"
      ? formatCorrelation(hit.cell.r)
      : "not significant";
    const k = acrossMatrix && acrossMatrix.k ? acrossMatrix.k : acrossK;
    const listed = hit.row
      ? `<br>Listed under ${escapeHtml(formatAcrossTissueLabel(hit.row.groupTissue))} (#${hit.row.rank})`
      : "";
    const topIn = hit.row && Array.isArray(hit.row.topIn) && hit.row.topIn.length
      ? `<br>Top ${k} in: ${hit.row.topIn.map((h) => `${escapeHtml(formatAcrossTissueLabel(h.tissueId))} (#${h.rank})`).join(", ")}`
      : "";
    acrossTooltip.hidden = false;
    acrossTooltip.innerHTML = `<strong>${escapeHtml(hit.rowName)}</strong><br>${escapeHtml(formatAcrossTissueLabel(hit.tissueId))}<br>r = ${escapeHtml(rText)}${fdrText ? `<br>FDR = ${escapeHtml(fdrText)}` : ""}${listed}${topIn}`;
    const pad = 12;
    let left = evt.clientX + pad;
    let top = evt.clientY + pad;
    const tw = acrossTooltip.offsetWidth || 200;
    const th = acrossTooltip.offsetHeight || 60;
    if (left + tw > window.innerWidth - 8) left = evt.clientX - tw - pad;
    if (top + th > window.innerHeight - 8) top = evt.clientY - th - pad;
    acrossTooltip.style.left = `${left}px`;
    acrossTooltip.style.top = `${top}px`;
  });
  canvas.addEventListener("mouseleave", () => {
    if (acrossTooltip) acrossTooltip.hidden = true;
  });
}

function renderAcrossHeatmap() {
  const canvas = el("acrossHeatmap");
  const wrap = el("acrossHeatmapWrap");
  if (!canvas) return;
  bindAcrossHover();
  acrossHitCells = [];
  if (acrossTooltip) acrossTooltip.hidden = true;

  if (!acrossViewAvailable()) {
    if (acrossStatus) {
      acrossStatus.textContent = "Select two or more tissues and Build network to compare neighbourhoods. Network Heatmap is still the per-tissue view.";
    }
    const ctx = sizeAcrossCanvas(canvas, Math.max(wrap ? wrap.clientWidth : 640, 640), 160);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 640, 160);
    ctx.fillStyle = "#555";
    ctx.font = "13px Arial, sans-serif";
    ctx.fillText("Across tissues needs two or more tissues in the current result.", 16, 48);
    acrossMatrix = null;
    return;
  }

  const matrix = buildAcrossTissueMatrix();
  acrossMatrix = matrix;
  const nRows = matrix.rows.length;
  const nCols = matrix.columns.length;
  if (resultMeta && lastQuery) {
    resultMeta.hidden = false;
    copyLinkButton.hidden = false;
    resultMeta.textContent = `${lastQuery.selectedCount} pathway(s) across ${lastQuery.groupCount} group(s) × ${lastQuery.tissueIds.length} tissues — ${nRows} across-tissue neighbour row(s)`;
  }
  if (acrossStatus) {
    const emptyN = matrix.colMeta.filter((c) => c.empty).length;
    const modeBit = matrix.rowMode === ACROSS_ROW_REPEAT
      ? `top ${matrix.k} in each tissue; shared neighbours repeat`
      : `union of top ${matrix.k} per tissue`;
    acrossStatus.textContent = nRows
      ? `${nRows} row${nRows === 1 ? "" : "s"} (${modeBit}). Scale ±${matrix.maxAbs.toFixed(2)}.${emptyN ? ` ${emptyN} column(s) have no significant edges.` : ""}`
      : "No FDR-significant neighbours at the current cutoffs.";
  }

  const cellW = 78;
  const cellH = 28;
  const groupW = 22;
  const labelW = fullNodeNames ? 360 : 220;
  const headerH = 78;
  const legendW = 70;
  const pad = 12;
  const groupGap = 5;
  const combinedGap = 10;

  const colX = [];
  let x = pad + groupW + labelW;
  for (let i = 0; i < nCols; i++) {
    if (matrix.columns[i] === "combined") x += combinedGap;
    colX.push(x);
    x += cellW;
  }
  const gridW = nCols ? colX[nCols - 1] + cellW : pad + groupW + labelW;
  const rowY = [];
  let y = headerH;
  let prevGroup = null;
  for (let i = 0; i < nRows; i++) {
    const group = matrix.rows[i].groupTissue;
    if (prevGroup && group !== prevGroup) y += groupGap;
    rowY.push(y);
    y += cellH;
    prevGroup = group;
  }
  const gridH = nRows ? rowY[nRows - 1] + cellH : headerH + 40;
  const cssW = Math.max(wrap ? wrap.clientWidth || 0 : 0, gridW + legendW + pad);
  const cssH = Math.max(gridH + pad, 220);
  const ctx = sizeAcrossCanvas(canvas, cssW, cssH);

  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, cssW, cssH);
  ctx.font = "11px Arial, sans-serif";
  ctx.textBaseline = "middle";

  for (let j = 0; j < nCols; j++) {
    const cx = colX[j];
    const label = formatAcrossTissueLabel(matrix.columns[j]);
    const lines = wrapAcrossLabel(ctx, label, cellW - 6, 3);
    ctx.fillStyle = "#222";
    ctx.textAlign = "center";
    const top = 10;
    lines.forEach((line, li) => ctx.fillText(line, cx + cellW / 2, top + 10 + li * 12));
    if (matrix.colMeta[j].annotation) {
      ctx.fillStyle = "#666";
      ctx.font = "italic 9px Arial, sans-serif";
      const notes = wrapAcrossLabel(ctx, matrix.colMeta[j].annotation, cellW - 6, 2);
      notes.forEach((line, li) => ctx.fillText(line, cx + cellW / 2, top + 10 + lines.length * 12 + 10 + li * 10));
      ctx.font = "11px Arial, sans-serif";
    }
    if (matrix.columns[j] === "combined" && j > 0) {
      ctx.fillStyle = "#222";
      ctx.fillRect(cx - combinedGap + 4, headerH - 8, 2, gridH - headerH + 8);
    }
  }

  prevGroup = null;
  let groupStartY = nRows ? rowY[0] : headerH;
  for (let i = 0; i <= nRows; i++) {
    const group = i < nRows ? matrix.rows[i].groupTissue : null;
    if (i === nRows || (prevGroup && group !== prevGroup)) {
      const endY = i < nRows ? rowY[i] - groupGap / 2 : gridH;
      const mid = (groupStartY + endY) / 2;
      ctx.save();
      ctx.translate(pad + groupW / 2, mid);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = "#444";
      ctx.textAlign = "center";
      ctx.font = "10px Arial, sans-serif";
      const gLabel = formatAcrossTissueLabel(prevGroup);
      const gLines = wrapAcrossLabel(ctx, gLabel, Math.max(40, endY - groupStartY - 4), 2);
      gLines.forEach((line, li) => ctx.fillText(line, 0, (li - (gLines.length - 1) / 2) * 11));
      ctx.restore();
      if (i < nRows) {
        ctx.fillStyle = "#888";
        ctx.fillRect(pad, rowY[i] - groupGap / 2 - 0.5, gridW - pad, 1);
        groupStartY = rowY[i];
      }
    }
    if (i < nRows) prevGroup = group;
  }

  ctx.font = "11px Arial, sans-serif";
  ctx.textAlign = "right";
  for (let i = 0; i < nRows; i++) {
    const ry = rowY[i];
    const label = acrossRowDisplay(matrix.rows[i].name);
    ctx.fillStyle = "#222";
    const lines = wrapAcrossLabel(ctx, label, labelW - 8, 2);
    lines.forEach((line, li) => {
      ctx.fillText(line, pad + groupW + labelW - 6, ry + cellH / 2 + (li - (lines.length - 1) / 2) * 11);
    });
    for (let j = 0; j < nCols; j++) {
      const cell = matrix.cells[i][j];
      const cx0 = colX[j];
      const sig = Boolean(cell && cell.sig && typeof cell.r === "number");
      ctx.fillStyle = sig ? acrossCorrFill(cell.r, matrix.maxAbs) : ACROSS_NS_FILL;
      ctx.fillRect(cx0, ry, cellW - 1, cellH - 1);
      if (sig) {
        const t = matrix.maxAbs > 0 ? Math.abs(cell.r) / matrix.maxAbs : 0;
        ctx.fillStyle = t > 0.55 ? "#fff" : "#111";
        ctx.textAlign = "center";
        ctx.fillText(cell.r.toFixed(2), cx0 + (cellW - 1) / 2, ry + cellH / 2);
        ctx.textAlign = "right";
      }
      acrossHitCells.push({
        x: cx0,
        y: ry,
        w: cellW - 1,
        h: cellH - 1,
        rowName: matrix.rows[i].name,
        row: matrix.rows[i],
        tissueId: matrix.columns[j],
        cell,
      });
    }
  }

  const legendX = gridW + 16;
  const legendY = headerH;
  const legendH = Math.max(120, Math.min(220, gridH - headerH));
  const grad = ctx.createLinearGradient(0, legendY, 0, legendY + legendH);
  grad.addColorStop(0, rgbCss(ACROSS_POS));
  grad.addColorStop(0.5, rgbCss(ACROSS_ZERO));
  grad.addColorStop(1, rgbCss(ACROSS_NEG));
  ctx.fillStyle = grad;
  ctx.fillRect(legendX, legendY, 14, legendH);
  ctx.strokeStyle = "#888";
  ctx.strokeRect(legendX + 0.5, legendY + 0.5, 13, legendH - 1);
  ctx.fillStyle = "#222";
  ctx.textAlign = "left";
  ctx.font = "10px Arial, sans-serif";
  const maxLabel = matrix.maxAbs ? matrix.maxAbs.toFixed(2) : "0";
  ctx.fillText(`+${maxLabel}`, legendX + 18, legendY + 6);
  ctx.fillText("0", legendX + 18, legendY + legendH / 2);
  ctx.fillText(`−${maxLabel}`, legendX + 18, legendY + legendH - 4);
  ctx.fillStyle = ACROSS_NS_FILL;
  ctx.fillRect(legendX, legendY + legendH + 16, 14, 14);
  ctx.strokeRect(legendX + 0.5, legendY + legendH + 16.5, 13, 13);
  ctx.fillStyle = "#222";
  ctx.fillText("n.s.", legendX + 18, legendY + legendH + 23);
}

function saveAcrossPng() {
  const canvas = el("acrossHeatmap");
  if (!canvas || !canvas.width) {
    showError("No heatmap to save.");
    return;
  }
  const filename = `pcxn_across_tissues_${Date.now()}.png`;
  if (typeof canvas.toBlob !== "function") {
    downloadHref(canvas.toDataURL("image/png"), filename);
    return;
  }
  canvas.toBlob((blob) => {
    if (!blob) {
      showError("Could not save the heatmap image.");
      return;
    }
    const url = URL.createObjectURL(blob);
    downloadHref(url, filename);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, "image/png");
}

function exportAcrossCsv() {
  const matrix = acrossMatrix || buildAcrossTissueMatrix();
  if (!matrix || !matrix.rows.length) {
    showError("No across-tissue matrix to export.");
    return;
  }
  const header = ["pathway", "listed_in", "rank", ...matrix.columns];
  const lines = [header, ...matrix.rows.map((row, i) => {
    const vals = matrix.cells[i].map((cell) => (
      cell && cell.sig && typeof cell.r === "number" ? formatCorrelation(cell.r) : ""
    ));
    return [row.name, row.groupTissue, String(row.rank || ""), ...vals];
  })];
  const csv = lines.map((row) => row.map(csvField).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `pcxn_across_tissues_${matrix.rows.length}rows_${Date.now()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function renderHeatmap(edges) {
  const clustering = ensurePathwayClustering(edges);
  const labels =
    clustering.order && clustering.order.length
      ? clustering.order.slice()
      : Array.from(new Set(edges.flatMap((e) => [e.pathway_a, e.pathway_b])));
  const corrLookup = new Map();
  for (const e of edges) {
    corrLookup.set(`${e.pathway_a}|${e.pathway_b}`, e.correlation);
    corrLookup.set(`${e.pathway_b}|${e.pathway_a}`, e.correlation);
  }
  const matrix = labels.map((a) =>
    labels.map((b) => (a === b ? 1 : corrLookup.get(`${a}|${b}`) || 0))
  );
  const clusterAnnot = labels.map((name) => {
    const clusterId = clustering.assignment.get(name);
    if (clusterId == null) return "unassigned";
    const cluster = clustering.clusters.find((c) => c.id === clusterId);
    return cluster ? cluster.label : `cluster ${clusterId + 1}`;
  });
  const cxData = {
    y: {
      vars: labels,
      smps: labels,
      data: matrix,
    },
    x: { Cluster: clusterAnnot },
    z: { Cluster: clusterAnnot },
  };
  const host = el("heatmapWrap") || el("heatmap").parentElement;
  const longest = labels.reduce((n, name) => Math.max(n, String(name).length), 0);
  const cssH = Math.min(760, Math.max(580, 320 + labels.length * 16 + Math.min(longest, 36) * 4));
  const cssW = Math.max(host.clientWidth || 0, 640);
  if (cxChart) {
    host.innerHTML = "";
    const next = document.createElement("canvas");
    next.id = "heatmap";
    host.appendChild(next);
    cxChart = null;
  }
  const canvas = el("heatmap");
  canvas.width = cssW;
  canvas.height = cssH;
  canvas.style.width = "100%";
  canvas.style.height = `${cssH}px`;
  canvas.removeAttribute("data-maxwidth");
  canvas.removeAttribute("data-maxheight");
  const metricLabel =
    clusterWeightMode === "jaccard"
      ? "Jaccard"
      : clusterWeightMode === "overlap"
        ? "overlap"
        : "|r|";
  cxChart = new CanvasXpress("heatmap", cxData, {
    graphType: "Heatmap",
    heatmapIndicatorHistogram: false,
    showTransition: false,
    showToolbar: false,
    samplesClustered: false,
    variablesClustered: false,
    maxSmpStringLen: 200,
    maxVarStringLen: 200,
    smpTextRotate: 0,
    varTextRotate: 45,
    title: `Ordered by shared ${metricLabel} clustering`,
  });
}
