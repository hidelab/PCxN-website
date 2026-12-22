"use strict";
/* Live threshold re-filtering and graph roster / pathway links. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

// ---------- Live re-filter sliders (no new fetch, matches old app) ----------
function updateSliderLabels() {
  if (corrSliderValue) corrSliderValue.textContent = Number(corrSlider.value).toFixed(2);
  if (overlapSliderValue) {
    overlapSliderValue.textContent = Number(overlapSlider ? overlapSlider.value : 0).toFixed(2);
  }
  if (jaccardSliderValue) {
    jaccardSliderValue.textContent = Number(jaccardSlider ? jaccardSlider.value : 0).toFixed(2);
  }
}
function refreshNetworkFilterView() {
  const visible = currentlyVisibleEdges();
  if (activeTab === "network" && isCyLive()) {
    try {
      syncNetworkElements(visible);
      renderGraphNodeTable();
      renderLegend();
      updateResultMeta();
      updateCutoffReset();
      return;
    } catch (err) {
      console.error("Incremental network update failed:", err);
    }
  }
  if (activeTab === "pathways" && !isAcrossScope()) {
    try {
      renderPathwayInfoTable();
      renderLegend();
      updateResultMeta();
      updateCutoffReset();
      return;
    } catch (err) {
      console.error("Pathway table update failed:", err);
    }
  }
  if (cachedEdges || acrossViewAvailable()) renderAll();
}

function onSliderChange() {
  withDeferredModuleClustering(() => onSliderChangeNow());
}
function onSliderChangeNow() {
  corrManuallyAdjusted = true;
  corrCutoffInput.value = corrSlider.value;
  if (overlapCutoffInput && overlapSlider) overlapCutoffInput.value = overlapSlider.value;
  if (jaccardCutoffInput && jaccardSlider) jaccardCutoffInput.value = jaccardSlider.value;
  updateSliderLabels();
  writeUrlState();
  if (isAcrossScope()) {
    applyAcrossScope();
    return;
  }
  refreshNetworkFilterView();
}

function onGeneSetCutoffInputChange() {
  withDeferredModuleClustering(() => onGeneSetCutoffInputChangeNow());
}
function onGeneSetCutoffInputChangeNow() {
  if (overlapSlider && overlapCutoffInput) {
    overlapSlider.value = String(readGeneSetCutoff(overlapCutoffInput, 0));
  }
  if (jaccardSlider && jaccardCutoffInput) {
    jaccardSlider.value = String(readGeneSetCutoff(jaccardCutoffInput, 0));
  }
  updateSliderLabels();
  writeUrlState();
  if (!results || results.hidden) return;
  if (isAcrossScope()) {
    applyAcrossScope();
    return;
  }
  refreshNetworkFilterView();
}

function onCorrCutoffInputChange(event) {
  const commit = !event || event.type === "change";
  withDeferredModuleClustering(() => onCorrCutoffInputChangeNow(commit));
}
function onCorrCutoffInputChangeNow(commit) {
  const max = Number(corrSlider && corrSlider.max) || 1;
  const raw = String(corrCutoffInput.value ?? "").trim();
  const n = parseFloat(raw);
  // Number inputs report an empty value while the user is still typing a
  // decimal such as "0." — rewriting the field then would drop the decimal.
  if (!Number.isFinite(n)) {
    if (!commit) return;
    const fallback = Number(corrSlider && corrSlider.value);
    corrCutoffInput.value = String(Number.isFinite(fallback) ? fallback : 0);
    return;
  }
  const value = Math.max(0, Math.min(max, n));
  if (commit) corrCutoffInput.value = String(value);
  if (corrSlider) corrSlider.value = String(value);
  corrManuallyAdjusted = true;
  updateSliderLabels();
  writeUrlState();
  if (!results || results.hidden) return;
  if (isAcrossScope()) {
    applyAcrossScope();
    return;
  }
  refreshNetworkFilterView();
}

// ---------- Rendering ----------
function sliderPassingEdges() {
  if (!cachedEdges) return [];
  const overlapCutOff = readGeneSetCutoff(overlapSlider || overlapCutoffInput, 0);
  const jaccardCutOff = readGeneSetCutoff(jaccardSlider || jaccardCutoffInput, 0);
  if (isAcrossScope()) {
    return cachedEdges.filter((e) => passesGeneSetCutoffs(e, overlapCutOff, jaccardCutOff));
  }
  const corrCutOff = parseFloat(corrSlider.value);
  const cache = activeTissueCache();
  const inclusive = Boolean(cache && cache.corrInclusive && !corrManuallyAdjusted);
  return cachedEdges.filter((e) => {
    const abs = Math.abs(e.correlation);
    const corrOk = inclusive ? abs + 1e-12 >= corrCutOff : abs > corrCutOff;
    return corrOk && passesGeneSetCutoffs(e, overlapCutOff, jaccardCutOff);
  });
}

function acrossEdgeModeAllows(edge) {
  if (!isAcrossScope() || acrossEdgeMode === ACROSS_EDGE_ALL) return true;
  if (acrossEdgeMode === ACROSS_EDGE_FLIP) return Boolean(edge.signFlip);
  if (acrossEdgeMode === ACROSS_EDGE_SAME) return !edge.signFlip;
  return true;
}

function currentlyVisibleEdges() {
  return sliderPassingEdges().filter(
    (e) =>
      !hiddenGraphNames.has(e.pathway_a) &&
      !hiddenGraphNames.has(e.pathway_b) &&
      acrossEdgeModeAllows(e)
  );
}

function activeTissueCache() {
  if (!activeTissueId || activeTissueId === ACROSS_SCOPE_ID) return null;
  return tissueResults[activeTissueId] || null;
}

function graphRosterEntries() {
  const seen = new Set();
  const rows = [];
  const cache = activeTissueCache();
  const groupByName = lastQuery ? lastQuery.groupByName : new Map();

  function add(name, fallbackRole) {
    if (!name || seen.has(name)) return;
    seen.add(name);
    const entry = pathwayByName.get(name);
    const groupInfo = groupByName.get(name);
    const extra = cache && cache.extraNames && cache.extraNames.includes(name);
    rows.push({
      name,
      role: groupInfo ? groupInfo.name : extra ? "Added" : fallbackRole,
      roleKind: groupInfo ? "selected" : extra ? "added" : "neighbor",
      color: groupInfo ? cssColor(groupInfo.color) : extra ? ADDED_COLOR : NEIGHBOR_COLOR,
      collection: entry && entry.source_db ? sourceDbLabel(entry.source_db) : "",
      hidden: hiddenGraphNames.has(name),
    });
  }

  if (lastQuery) {
    for (const g of lastQuery.groups) {
      for (const name of g.pathways) add(name, g.name);
    }
  }
  if (isAcrossScope() && lastQuery) {
    for (const tissueId of lastQuery.tissueIds || []) {
      const tcache = tissueResults[tissueId];
      if (!tcache || tcache.status !== "ok") continue;
      for (const name of tcache.neighborNames || []) add(name, "Neighbor");
      for (const name of tcache.extraNames || []) add(name, "Added");
      for (const e of tcache.edges || []) {
        add(e.pathway_a, "Neighbor");
        add(e.pathway_b, "Neighbor");
      }
    }
  } else if (cache) {
    for (const name of cache.neighborNames || []) add(name, "Neighbor");
    for (const name of cache.extraNames || []) add(name, "Added");
    for (const e of cache.edges || []) {
      add(e.pathway_a, "Neighbor");
      add(e.pathway_b, "Neighbor");
    }
  }
  const order = { selected: 0, added: 1, neighbor: 2 };
  rows.sort((a, b) => order[a.roleKind] - order[b.roleKind] || a.name.localeCompare(b.name));
  return rows;
}

function degreeIfShown(name) {
  return connectionsFor(name).length;
}

function pathwayRoleInfo(name) {
  const groupByName = lastQuery ? lastQuery.groupByName : new Map();
  const groupInfo = groupByName.get(name);
  if (groupInfo) return { role: groupInfo.name, color: cssColor(groupInfo.color) };
  const cache = activeTissueCache();
  if (cache && cache.extraNames && cache.extraNames.includes(name)) {
    return { role: "Added", color: ADDED_COLOR };
  }
  return { role: "Neighbor", color: NEIGHBOR_COLOR };
}

function connectionsFor(name) {
  const rows = [];
  for (const e of sliderPassingEdges()) {
    const other = e.pathway_a === name ? e.pathway_b : e.pathway_b === name ? e.pathway_a : null;
    if (!other || hiddenGraphNames.has(other)) continue;
    const info = pathwayRoleInfo(other);
    rows.push({
      name: other,
      role: info.role,
      color: info.color,
      correlation: e.correlation,
      overlap_coefficient: e.overlap_coefficient,
      jaccard_index: e.jaccard_index,
      p: e[pColumn],
      fdr: e[fdrColumn],
    });
  }
  rows.sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));
  return rows;
}

let linksDialogPathway = "";

function openPathwayLinks(pathwayName) {
  linksDialogPathway = pathwayName;
  const rows = connectionsFor(pathwayName);
  linksDialogTitle.textContent = pathwayLabel(pathwayName);
  if (rows.length === 0) {
    linksDialogMeta.textContent = "No connections in the current view.";
    linksDialogList.innerHTML = `<p class="genes-dialog-empty">This pathway has no edges after the current cutoffs and hidden nodes.</p>`;
    copyPathwayLinksButton.hidden = true;
  } else {
    linksDialogMeta.textContent = `${rows.length} connection${rows.length === 1 ? "" : "s"}`;
    copyPathwayLinksButton.hidden = false;
    const body = rows
      .map(
        (link) => `<tr>
          <td title="${escapeHtml(link.name)}">${escapeHtml(pathwayLabel(link.name))}</td>
          <td><span class="graph-swatch" style="background:${cssColor(link.color, NEIGHBOR_COLOR)}"></span>${escapeHtml(link.role)}</td>
          <td class="num">${formatCorrelation(link.correlation)}</td>
          <td class="num">${formatGeneSetMetric(link.overlap_coefficient)}</td>
          <td class="num">${formatGeneSetMetric(link.jaccard_index)}</td>
          <td class="num">${formatMetric(link.p)}</td>
          <td class="num">${formatMetric(link.fdr)}</td>
        </tr>`
      )
      .join("");
    linksDialogList.innerHTML = `<table><thead><tr><th>Pathway</th><th>Role</th><th>Correlation</th><th>Overlap</th><th>Jaccard</th><th>p-value</th><th>FDR</th></tr></thead><tbody>${body}</tbody></table>`;
  }
  linksDialog.showModal();
}
