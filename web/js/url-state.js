"use strict";
/* Shareable-URL read/write and label loading. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

function routingParams() {
  const current = new URLSearchParams(window.location.search);
  const keep = new URLSearchParams();
  for (const key of ROUTING_PARAMS) {
    if (current.has(key)) keep.set(key, current.get(key));
  }
  return keep;
}

function setHomeLink() {
  const params = routingParams();
  const qs = params.toString();
  const href = qs ? `index.html?${qs}` : "index.html";
  homeLink.href = href;
  if (homeBrand) homeBrand.href = href;
}

// Pathway names in this dataset can contain almost any punctuation (colons,
// commas, parens - see the design doc), so groups/their pathway lists are
// round-tripped as one JSON blob rather than a hand-rolled delimiter scheme.
// URLSearchParams handles percent-encoding on write/decode on read.
function writeUrlState() {
  const params = routingParams();
  if (!legacyFlatLayout && activeBackgroundId) params.set("background", activeBackgroundId);
  else params.delete("background");
  const seedCount = flattenQuerySet().length;
  if (seedCount === 0) {
    if (startMode && startMode !== "pathways") params.set("start", startMode);
    const qs = params.toString();
    const next = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    history.replaceState(null, "", next);
    return;
  }
  const tissues = selectedTissueIds();
  if (tissues.length) params.set("tissues", tissues.join(","));
  if (collectionSelect.value) params.set("collection", collectionSelect.value);
  const groupsPayload = groups
    .filter((g) => g.pathways.length > 0)
    .map((g) => ({ name: g.name, color: g.color, pathways: g.pathways.map((p) => p.pathway_name) }));
  if (groupsPayload.length > 0) {
    params.set("groups", JSON.stringify(groupsPayload));
  }
  params.set("topN", topNInput.value);
  params.set("corr", corrCutoffInput.value);
  params.set("overlap", overlapCutoffInput ? overlapCutoffInput.value : "0");
  params.set("jaccard", jaccardCutoffInput ? jaccardCutoffInput.value : "0");
  if (lastQuery) {
    if (isAcrossScope()) params.set("scope", ACROSS_SCOPE_ID);
    params.set("tab", activeTab === "across" ? "heatmap" : activeTab);
    params.set("acrossK", String(acrossK));
    if (acrossRowMode === ACROSS_ROW_REPEAT) params.set("acrossRows", ACROSS_ROW_REPEAT);
    if (acrossEdgeMode === ACROSS_EDGE_FLIP || acrossEdgeMode === ACROSS_EDGE_SAME) {
      params.set("acrossEdges", acrossEdgeMode);
    }
  }
  const next = `${window.location.pathname}?${params.toString()}`;
  history.replaceState(null, "", next);
}

function applyUrlFields() {
  const params = new URLSearchParams(window.location.search);
  const start = params.get("start");
  if (start === "genes" || start === "scores" || start === "pathways" || start === "keywords") {
    setStartMode(start === "keywords" ? "pathways" : start, false);
  }
  if (params.get("collection") && collectionSelect.querySelector(`option[value="${CSS.escape(params.get("collection"))}"]`)) {
    collectionSelect.value = params.get("collection");
  }
  if (params.get("topN")) topNInput.value = params.get("topN");
  if (params.get("corr")) corrCutoffInput.value = params.get("corr");
  if (params.get("overlap") && overlapCutoffInput) overlapCutoffInput.value = params.get("overlap");
  if (params.get("jaccard") && jaccardCutoffInput) jaccardCutoffInput.value = params.get("jaccard");
  const kParam = params.get("acrossK");
  if (kParam != null && kParam !== "") {
    acrossK = clampAcrossK(kParam);
    if (acrossKInput) acrossKInput.value = String(acrossK);
  }
  acrossRowMode = normalizeAcrossRowMode(params.get("acrossRows"));
  syncAcrossRowToggleButtons();
  acrossEdgeMode = normalizeAcrossEdgeMode(params.get("acrossEdges"));
  syncAcrossEdgeToggleButtons();
  const scopeParam = params.get("scope");
  const tabParam = params.get("tab");
  if (scopeParam === ACROSS_SCOPE_ID || tabParam === "across") {
    pendingAcrossScope = true;
  }
  if (tabParam === "across") {
    pendingUrlTab = "heatmap";
  } else if (
    tabParam === "network" ||
    tabParam === "table" ||
    tabParam === "heatmap" ||
    tabParam === "pathways"
  ) {
    pendingUrlTab = tabParam;
  }

  const groupsParam = params.get("groups");
  if (groupsParam) {
    try {
      const parsed = JSON.parse(groupsParam);
      if (Array.isArray(parsed) && parsed.length > 0) {
        loadGroupsFromPayload(parsed);
      }
    } catch (err) {
      console.error("Malformed ?groups= URL parameter, ignoring:", err);
    }
  }
  updateLandingCollectionHint();
  updateLandingState();
}

async function loadLabels(relPath) {
  const path = relPath || "labels.json";
  try {
    labelsData = await fetchJSON(path, { cache: "no-store" });
  } catch (_) {
    labelsData = { backgrounds: {}, tissues: {} };
  }
}

function parseUrlBackground(catalogs) {
  const params = new URLSearchParams(window.location.search);
  const fromUrl = (params.get("background") || "").trim();
  const ids = (catalogs.backgrounds || []).map((b) => b.background_id);
  if (fromUrl && ids.includes(fromUrl)) return fromUrl;
  if (catalogs.default_background && ids.includes(catalogs.default_background)) {
    return catalogs.default_background;
  }
  return ids[0] || "";
}

async function loadBackground(backgroundId, { preserveTissues = false } = {}) {
  if (!catalogsIndexData || legacyFlatLayout) {
    activeBackgroundId = backgroundId || "";
    return;
  }
  const entry = (catalogsIndexData.backgrounds || []).find((b) => b.background_id === backgroundId);
  if (!entry) throw new Error(`Unknown background '${backgroundId}'`);
  activeBackgroundId = backgroundId;
  const tissuesPath = entry.tissues_index || `${backgroundId}/tissues_index.json`;
  // tissues_index paths inside the file are relative to the background folder;
  // fetch the index with its catalog-relative path (already includes background/).
  tissuesIndexData = await fetchJSON(tissuesPath, { cache: "no-store" });
  if (!tissuesIndexData.tissues || tissuesIndexData.tissues.length === 0) {
    throw new Error(`No tissues listed for background '${backgroundId}'`);
  }
  const nextTissues = preserveTissues
    ? selectedTissueIds().filter((id) => tissuesIndexData.tissues.some((t) => t.tissue_id === id))
    : [];
  const initial = nextTissues.length ? nextTissues : parseUrlTissues();
  populateTissueList(initial.length ? initial : defaultTissueIds());
  renderBackgroundSelect();
  updateTissueSummary();
}

function renderBackgroundSelect() {
  const sel = el("backgroundSelect");
  if (!sel) return;
  const wrap = el("backgroundField");
  if (legacyFlatLayout || !catalogsIndexData || !(catalogsIndexData.backgrounds || []).length) {
    if (wrap) wrap.hidden = true;
    return;
  }
  if (wrap) wrap.hidden = false;
  const current = sel.value;
  sel.innerHTML = "";
  for (const b of catalogsIndexData.backgrounds) {
    const opt = document.createElement("option");
    opt.value = b.background_id;
    opt.textContent = backgroundLabel(b.background_id);
    sel.appendChild(opt);
  }
  sel.value = activeBackgroundId || current || catalogsIndexData.default_background || "";
}

async function onBackgroundChange() {
  const sel = el("backgroundSelect");
  if (!sel || sel.value === activeBackgroundId) return;
  clearError();
  setBusy(true);
  try {
    await loadBackground(sel.value, { preserveTissues: true });
    const tissueId = referenceTissueId(selectedTissueIds()) || defaultTissueIds()[0];
    await loadTissue(tissueId);
    writeUrlState();
    updateFetchCounter();
  } catch (err) {
    showError(`Could not switch background: ${err.message}`);
  } finally {
    setBusy(false);
  }
}
