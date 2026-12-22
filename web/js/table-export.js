"use strict";
/* Edge table, CSV/PNG export helpers. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

function formatAcrossEdgeSummary(edge) {
  if (!edge || !edge.byTissue) return "";
  const bits = [];
  for (const tissueId of Object.keys(edge.byTissue)) {
    const hit = edge.byTissue[tissueId];
    bits.push(`${formatAcrossTissueLabel(tissueId)} r=${formatCorrelation(hit.correlation)}`);
  }
  const flip = edge.signFlip ? " · sign flip" : "";
  return `${bits.join("; ")}${flip}`;
}

function renderTable(edges) {
  if (dataTable) {
    dataTable.destroy();
    dataTable = null;
  }
  const tbody = el("edgeTable").querySelector("tbody");
  tbody.innerHTML = "";
  for (const e of edges) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td><button type="button" class="pathway-link" data-pathway="${escapeHtml(
      e.pathway_a
    )}" title="${escapeHtml(e.pathway_a)}">${escapeHtml(pathwayLabel(e.pathway_a))}</button></td><td><button type="button" class="pathway-link" data-pathway="${escapeHtml(
      e.pathway_b
    )}" title="${escapeHtml(e.pathway_b)}">${escapeHtml(pathwayLabel(e.pathway_b))}</button></td><td>${formatCorrelation(
      e.correlation
    )}</td><td>${formatGeneSetMetric(e.overlap_coefficient)}</td><td>${formatGeneSetMetric(
      e.jaccard_index
    )}</td><td>${formatMetric(e[pColumn])}</td><td>${formatMetric(e[fdrColumn])}</td>`;
    tbody.appendChild(tr);
  }
  dataTable = new DataTable("#edgeTable", {
    order: [[2, "desc"]],
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Hand-rolled CSV export (no library dependency): builds a CSV blob from the
// currently-visible edges and triggers a download via a throwaway <a>.
function csvField(value) {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function downloadHref(href, filename) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function figureFilename(kind) {
  const tissue = isAcrossScope() ? "across_tissues" : (activeTissueId || currentTissueId || "tissue");
  return `pcxn_${kind}_${tissue}_${Date.now()}.png`;
}

function wrapCanvasText(ctx, text, maxWidth) {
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
  return lines;
}

function composeNetworkPngWithLegend(graphSource) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = typeof graphSource === "string" ? "" : URL.createObjectURL(graphSource);
    img.onload = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      const scale = 2;
      const pad = 24 * scale;
      const swatch = 14 * scale;
      const rowH = 22 * scale;
      const gap = 18 * scale;
      const noteLineH = 18 * scale;
      const bg = "#ffffff";
      const muted = "#6b7280";
      const font = `"Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif`;
      const items = networkLegendItems();
      const notes = networkLegendNotes();
      const measure = document.createElement("canvas").getContext("2d");
      measure.font = `600 ${13 * scale}px ${font}`;
      const contentW = Math.max(img.width, 420 * scale);
      const maxText = contentW - pad * 2;
      const laid = [];
      let x = pad;
      let y = 0;
      for (const item of items) {
        const w = swatch + 8 * scale + measure.measureText(item.label).width;
        if (x > pad && x + w > contentW - pad) {
          x = pad;
          y += rowH;
        }
        laid.push({ ...item, x, y });
        x += w + gap;
      }
      const legendH = items.length ? y + rowH : 0;
      measure.font = `${12 * scale}px ${font}`;
      const noteLines = notes.flatMap((note) => wrapCanvasText(measure, note, maxText));
      const notesH = noteLines.length ? 8 * scale + noteLines.length * noteLineH : 0;
      const footerH = pad + legendH + notesH + pad;
      const canvas = document.createElement("canvas");
      canvas.width = contentW;
      canvas.height = img.height + footerH;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, Math.round((contentW - img.width) / 2), 0);
      const baseY = img.height + pad;
      ctx.font = `600 ${13 * scale}px ${font}`;
      ctx.textBaseline = "middle";
      for (const item of laid) {
        const midY = baseY + item.y + rowH / 2;
        ctx.beginPath();
        ctx.fillStyle = item.color;
        ctx.arc(item.x + swatch / 2, midY, swatch / 2, 0, Math.PI * 2);
        ctx.fill();
        if (item.letter) {
          ctx.font = `700 ${9 * scale}px ${font}`;
          ctx.textAlign = "center";
          ctx.fillStyle = groupInkColor(item.color);
          ctx.fillText(item.letter, item.x + swatch / 2, midY);
          ctx.textAlign = "left";
          ctx.font = `600 ${13 * scale}px ${font}`;
        }
        ctx.fillStyle = muted;
        ctx.fillText(item.label, item.x + swatch + 8 * scale, midY);
      }
      ctx.font = `${12 * scale}px ${font}`;
      ctx.textBaseline = "top";
      ctx.fillStyle = muted;
      let ny = baseY + legendH + 8 * scale;
      for (const line of noteLines) {
        ctx.fillText(line, pad, ny);
        ny += noteLineH;
      }
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read the network image."));
    };
    img.src = objectUrl || graphSource;
  });
}

function saveNetworkPng() {
  if (!isCyLive() || cy.elements().empty()) {
    showError("No network to save.");
    return;
  }
  const png = cy.png({
    output: "blob-promise",
    bg: "#ffffff",
    full: true,
    scale: 2,
    maxWidth: 4096,
    maxHeight: 4096,
  });
  Promise.resolve(png)
    .then((blob) => {
      if (!blob) throw new Error("empty image");
      return composeNetworkPngWithLegend(blob);
    })
    .then((href) => downloadHref(href, figureFilename("network")))
    .catch((err) => {
      showError(`Could not save the network image. ${err && err.message ? err.message : err}`);
    });
}

function saveHeatmapPng() {
  if (isAcrossScope() && activeTab === "heatmap") {
    saveAcrossPng();
    return;
  }
  const wrap = el("heatmap");
  const canvases = [];
  if (wrap) {
    if (wrap.tagName === "CANVAS") canvases.push(wrap);
    canvases.push(...wrap.querySelectorAll("canvas"));
    if (wrap.parentElement) {
      for (const c of wrap.parentElement.querySelectorAll("canvas")) {
        if (!canvases.includes(c)) canvases.push(c);
      }
    }
  }
  const usable = canvases.filter((c) => c.width && c.height);
  if (!cxChart || usable.length === 0) {
    showError("No heatmap to save.");
    return;
  }
  let canvas = usable[0];
  if (usable.length > 1) {
    const w = Math.max(...usable.map((c) => c.width));
    const h = Math.max(...usable.map((c) => c.height));
    canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    for (const c of usable) ctx.drawImage(c, 0, 0);
  }
  if (typeof canvas.toBlob !== "function") {
    downloadHref(canvas.toDataURL("image/png"), figureFilename("heatmap"));
    return;
  }
  canvas.toBlob((blob) => {
    if (!blob) {
      showError("Could not save the heatmap image.");
      return;
    }
    const url = URL.createObjectURL(blob);
    downloadHref(url, figureFilename("heatmap"));
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, "image/png");
}

function exportCsv() {
  const edges = currentlyVisibleEdges();
  if (edges.length === 0) {
    showError("No edges to export.");
    return;
  }
  const header = [
    "pathway_a",
    "pathway_b",
    "correlation",
    "overlap_coefficient",
    "jaccard_index",
    pColumn,
    fdrColumn,
    "module_a",
    "module_b",
  ];
  const moduleOf = pathwayModuleNames(edges);
  const rows = edges.map((e) => [
    e.pathway_a,
    e.pathway_b,
    e.correlation,
    e.overlap_coefficient,
    e.jaccard_index,
    e[pColumn],
    e[fdrColumn],
    moduleOf.get(e.pathway_a) || "",
    moduleOf.get(e.pathway_b) || "",
  ]);
  const csv = [header, ...rows].map((row) => row.map(csvField).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const groupCount = lastQuery ? lastQuery.groups.length : groups.length;
  const pathwayCount = lastQuery
    ? lastQuery.groups.reduce((n, g) => n + g.pathways.length, 0)
    : flattenQuerySet().length;
  a.download = `pcxn_${activeTissueId || currentTissueId}_${groupCount}groups_${pathwayCount}pathways_${Date.now()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
