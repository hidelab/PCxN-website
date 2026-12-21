"use strict";
/* Query replication: build neighborhoods, run JSON/parquet queries, legend, tissue tabs. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

// ---------- Query-replication algorithm (see design doc §9's generalization) ----------
// querySet: deduped array of {id, name} - the UNION of every group's members,
// flattened. Group identity plays no role here, only in rendering (below) -
// same as the legacy app's up/down split never affected its SQL query, only
// its frontend coloring.
function buildExploreResultFromNeighborhoods({
  querySet,
  topN,
  corrCutOff,
  fdrCutOff,
  tissueId,
  memberEdgesByName,
  failedQueryNames,
  fetchNeighborEdges,
}) {
  const queryNames = new Set(querySet.map((m) => m.name));
  const sigByName = new Map();
  const candidateScore = new Map();
  for (const edges of memberEdgesByName.values()) {
    for (const e of edges) {
      if (queryNames.has(e.pathway_b)) continue;
      if (!passesFdrCutoff(e, fdrCutOff)) continue;
      const score = Math.abs(e.correlation);
      const prevSig = sigByName.get(e.pathway_b);
      if (prevSig === undefined || score > prevSig.score) {
        sigByName.set(e.pathway_b, { name: e.pathway_b, correlation: e.correlation, score });
      }
      if (score > corrCutOff) {
        const prev = candidateScore.get(e.pathway_b);
        if (prev === undefined || score > prev) candidateScore.set(e.pathway_b, score);
      }
    }
  }

  let neighborNames;
  let threshold = defaultThresholdMeta(corrCutOff);
  if (querySet.length === 1) {
    const sigEdges = Array.from(sigByName.values()).sort((a, b) => b.score - a.score);
    threshold = resolveDynamicThreshold(sigEdges, {
      corrCutoff: corrCutOff,
      fdrCutoff: fdrCutOff,
      topN,
      tissueId,
    });
    neighborNames = threshold.edges.map((e) => e.name);
  } else {
    neighborNames = Array.from(candidateScore.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, topN)
      .map(([name]) => name);
  }

  const allowedNames = new Set([...queryNames, ...neighborNames]);
  const edgeMap = new Map();
  function addEdge(aName, bName, rec) {
    const key = [aName, bName].sort().join("|");
    const existing = edgeMap.get(key);
    if (!existing) {
      edgeMap.set(
        key,
        withGeneSetMetrics(
          {
            pathway_a: aName,
            pathway_b: bName,
            correlation: rec.correlation,
            [pColumn]: rec[pColumn],
            [fdrColumn]: rec[fdrColumn],
          },
          rec
        )
      );
    } else {
      withGeneSetMetrics(existing, rec);
    }
  }
  for (const [memberName, edges] of memberEdgesByName) {
    for (const e of edges) {
      if (allowedNames.has(e.pathway_b)) addEdge(memberName, e.pathway_b, e);
    }
  }

  return Promise.resolve(fetchNeighborEdges(neighborNames, allowedNames)).then((neighborPack) => {
    const failedNames = neighborPack.failedNames || [];
    for (const r of neighborPack.results || []) {
      for (const e of r.edges) {
        if (allowedNames.has(e.pathway_b)) addEdge(r.name, e.pathway_b, e);
      }
    }
    const seedSlices = {};
    for (const [name, edges] of memberEdgesByName) {
      seedSlices[name] = edges;
    }
    return {
      edges: Array.from(edgeMap.values()),
      neighborNames,
      failedQueryNames,
      failedNames,
      threshold,
      seedSlices,
      timing: neighborPack.timing || null,
    };
  });
}

async function runExploreQueryFromJson(querySet, topN, corrCutOff, fdrCutOff, tissueId) {
  const t0 = performance.now();
  let requests = 0;
  const failedQueryNames = [];
  const memberEdgesByName = new Map();
  const memberFetches = querySet.map((m) => {
    requests += 1;
    return fetchPathwaySlice(tissueId, m.id)
      .then((d) => ({ member: m, edges: d.edges }))
      .catch((err) => ({ member: m, error: err }));
  });
  const memberResults = await Promise.all(memberFetches);
  for (const r of memberResults) {
    if (r.error) {
      failedQueryNames.push(r.member.name);
      continue;
    }
    memberEdgesByName.set(r.member.name, r.edges);
  }
  if (failedQueryNames.length === querySet.length) {
    throw new Error(`All ${querySet.length} query pathway fetch(es) failed: ${failedQueryNames.join(", ")}`);
  }

  const result = await buildExploreResultFromNeighborhoods({
    querySet,
    topN,
    corrCutOff,
    fdrCutOff,
    tissueId,
    memberEdgesByName,
    failedQueryNames,
    fetchNeighborEdges: async (neighborNames) => {
      const failedNames = [];
      const neighborFetches = neighborNames.map((name) => {
        const entry = pathwayByName.get(name);
        if (!entry) return Promise.resolve({ name, error: new Error("not found in pathway_index") });
        requests += 1;
        return fetchPathwaySlice(tissueId, entry.pathway_id)
          .then((d) => ({ name, edges: d.edges }))
          .catch((err) => ({ name, error: err }));
      });
      const neighborResults = await Promise.all(neighborFetches);
      const results = [];
      for (const r of neighborResults) {
        if (r.error) {
          failedNames.push(r.name);
          continue;
        }
        results.push(r);
      }
      return { results, failedNames };
    },
  });
  result.timing = {
    backend: "json",
    tissueId,
    requests,
    ms: Math.round(performance.now() - t0),
  };
  return result;
}

async function runExploreQueryFromParquet(querySet, topN, corrCutOff, fdrCutOff, tissueId) {
  const t0 = performance.now();
  let requests = 0;
  const seedNames = querySet.map((m) => m.name);
  const failedQueryNames = [];
  const memberEdgesByName = new Map();

  // Top N = 0 → Space induced mode: all edges among seeds (same as JSON full
  // slices filtered to the query set). Use open corr/fdr so client sliders match JSON.
  if (topN <= 0) {
    requests += 1;
    const induced = await fetchParquetBatch({
      tissueIds: [tissueId],
      pathways: seedNames,
      topN: 0,
      corr: 0,
      fdr: 1,
      induced: true,
    });
    const neighborhoods = neighborhoodsFromParquetResults(induced.results, seedNames, tissueId);
    for (const m of querySet) {
      memberEdgesByName.set(m.name, neighborhoods.get(m.name) || []);
    }
    if (seedNames.every((n) => !(neighborhoods.get(n) || []).length) && !(induced.results || []).length) {
      throw new Error(`Parquet induced lookup returned no edges for ${tissueId}`);
    }
    const result = await buildExploreResultFromNeighborhoods({
      querySet,
      topN: 0,
      corrCutOff,
      fdrCutOff,
      tissueId,
      memberEdgesByName,
      failedQueryNames,
      fetchNeighborEdges: async () => ({ results: [], failedNames: [] }),
    });
    result.timing = {
      backend: "parquet-api",
      mode: "induced",
      tissueId,
      requests,
      ms: Math.round(performance.now() - t0),
    };
    return result;
  }

  // Top N > 0: neighbor lookup for ranking, then induced among seeds ∪ neighbors.
  const stage1TopN = Math.max(topN, PARQUET_SLICE_TOP_N);
  requests += 1;
  const stage1 = await fetchParquetBatch({
    tissueIds: [tissueId],
    pathways: seedNames,
    topN: stage1TopN,
    corr: 0,
    fdr: fdrCutOff,
    induced: false,
  });
  const neighborhoods = neighborhoodsFromParquetResults(stage1.results, seedNames, tissueId);
  for (const m of querySet) {
    memberEdgesByName.set(m.name, neighborhoods.get(m.name) || []);
  }
  if (seedNames.every((n) => !(neighborhoods.get(n) || []).length) && !(stage1.results || []).length) {
    throw new Error(`Parquet lookup returned no edges for ${tissueId} (${seedNames.join(", ")})`);
  }

  const result = await buildExploreResultFromNeighborhoods({
    querySet,
    topN,
    corrCutOff,
    fdrCutOff,
    tissueId,
    memberEdgesByName,
    failedQueryNames,
    fetchNeighborEdges: async (neighborNames, allowedNames) => {
      if (!neighborNames.length) return { results: [], failedNames: [] };
      // Induced among the full allowed set (seeds + neighbors) for JSON stage-2 parity.
      const allowed = Array.from(allowedNames);
      requests += 1;
      try {
        const stage2 = await fetchParquetBatch({
          tissueIds: [tissueId],
          pathways: allowed,
          topN: 0,
          corr: 0,
          fdr: 1,
          induced: true,
        });
        const byNode = neighborhoodsFromParquetResults(stage2.results, allowed, tissueId);
        // Include seeds too so weak seed–seed edges missing from stage-1 top_n appear.
        return {
          results: allowed.map((name) => ({ name, edges: byNode.get(name) || [] })),
          failedNames: [],
        };
      } catch (err) {
        return {
          results: [],
          failedNames: neighborNames.slice(),
          error: err,
        };
      }
    },
  });
  result.timing = {
    backend: "parquet-api",
    mode: "neighbors",
    tissueId,
    requests,
    ms: Math.round(performance.now() - t0),
  };
  return result;
}

async function runExploreQuery(querySet, topN, corrCutOff, fdrCutOff, tissueId) {
  if (usesParquetApi()) {
    return runExploreQueryFromParquet(querySet, topN, corrCutOff, fdrCutOff, tissueId);
  }
  return runExploreQueryFromJson(querySet, topN, corrCutOff, fdrCutOff, tissueId);
}

function buildGroupByNameMap() {
  const map = new Map();
  groups.forEach((g, idx) => {
    const name = g.name && g.name.trim() ? g.name.trim() : `Group ${idx + 1}`;
    for (const p of g.pathways) {
      map.set(p.pathway_name, { id: g.id, name, color: g.color });
    }
  });
  return map;
}

function formatQueryTimingSummary(timing) {
  if (!timing) return "";
  const backend = timing.backend || ACTIVE_DATA_BACKEND;
  const ms = timing.totalMs != null ? `${timing.totalMs} ms` : "";
  const req = timing.requests != null ? `${timing.requests} request(s)` : "";
  const parts = [backend, ms, req].filter(Boolean);
  return parts.length ? ` · ${parts.join(", ")}` : "";
}

function renderResultMeta(selectedCount, groupCount, neighborCount, edgeCount) {
  resultMeta.hidden = false;
  copyLinkButton.hidden = false;
  resultMeta.textContent = `${selectedCount} pathway(s) across ${groupCount} group(s) + ${neighborCount} neighbor(s), ${edgeCount} edges${formatQueryTimingSummary(lastQueryTiming)}`;
}

function networkLegendItems() {
  const items = [];
  if (scoreOverlayActive) {
    items.push({ color: aucToColor(SCORE_AUC_LO), label: "AUC ≤ 0.25 (down)" });
    items.push({ color: aucToColor(0.5), label: "AUC 0.5" });
    items.push({ color: aucToColor(SCORE_AUC_HI), label: "AUC ≥ 0.75 (up)" });
    items.push({ color: SCORE_UNSCORED_COLOR, label: "No score" });
  }
  const byModule = colorBy === "module" && !scoreOverlayActive;
  if (byModule && lastQuery && cachedEdges) {
    const edges = currentlyVisibleEdges();
    const clustering = panelClustering(edges);
    for (const c of clustering.clusters) {
      items.push({ color: moduleColor(c.id), label: `${moduleDisplayName(clustering, c.id)} ${c.shortDesc || ""}`.trim() });
    }
    const inModule = new Set(clustering.clusters.flatMap((c) => c.members));
    const shownNames = isCyLive()
      ? cy.nodes().filter((n) => !isClusterLabelNode(n)).map((n) => n.id())
      : clustering.labels;
    if (shownNames.some((name) => !inModule.has(name))) {
      items.push({ color: MODULE_UNASSIGNED_COLOR, label: clustering.method === "leiden" ? "No stable module" : "Not in a cluster" });
    }
  }
  const outline = scoreOverlayActive || byModule;
  if (lastQuery) {
    for (const g of lastQuery.groups) {
      if (!g.pathways.length) continue;
      const name = g.name && String(g.name).trim() ? String(g.name).trim() : "Group";
      items.push({
        color: cssColor(g.color, NEIGHBOR_COLOR),
        label: outline ? `${name} (outline)` : name,
      });
    }
  }
  if (!outline) items.push({ color: NEIGHBOR_COLOR, label: "Neighbor" });
  const extras = activeTissueCache() && activeTissueCache().extraNames ? activeTissueCache().extraNames : [];
  if (extras.length) items.push({ color: ADDED_COLOR, label: outline ? "Added (outline)" : "Added" });
  return items;
}

function networkLegendNotes() {
  const notes = [];
  for (const node of [classicLegendNote, emLegendNote, hubmapLegendNote, interestLegendNote, scoreLegendNote]) {
    if (!node || node.hidden) continue;
    const text = String(node.textContent || "")
      .replace(/\s*Click a node(?: or a table row)? to highlight(?: its)? neighbors\.?/i, "")
      .trim();
    if (text) notes.push(text);
  }
  return notes;
}

function renderLegend() {
  if (!lastQuery) {
    legendEl.innerHTML = "";
    return;
  }
  const items = networkLegendItems().map(
    (item) =>
      `<li><span class="legend-swatch" style="background:${cssColor(item.color)}"></span>${escapeHtml(item.label)}</li>`
  );
  let extra = "";
  if (scoreOverlayActive) {
    extra = `<div class="legend-auc"><span>0.25</span><span class="legend-auc-bar" aria-hidden="true"></span><span>0.75</span></div>
      <div class="legend-edge-key"><span><i class="legend-edge-sample" aria-hidden="true"></i> concordant with GTEx</span><span><i class="legend-edge-sample is-dashed" aria-hidden="true"></i> discordant with GTEx</span></div>`;
  }
  if (isAcrossScope()) {
    extra += `<div class="legend-edge-key"><span><i class="legend-edge-sample" aria-hidden="true"></i> same sign across tissues</span><span><i class="legend-edge-sample is-sign-flip" aria-hidden="true"></i> sign flips between tissues</span></div>`;
  }
  legendEl.innerHTML = `<ul class="legend-list">${items.join("")}</ul>${extra}`;
}

async function removeTissueFromNetwork(tissueId) {
  const current = selectedTissueIds();
  if (!current.includes(tissueId)) return;
  if (current.length <= 1) {
    showError("Keep at least one tissue in the network.");
    return;
  }
  setTissueChecks(current.filter((id) => id !== tissueId));
  await onTissueChange();
  await onGo();
}

function renderTissueTabs(tissueIds) {
  tissueTabList.innerHTML = "";
  tissueTabList.hidden = tissueIds.length === 0;
  const canRemove = tissueIds.length > 1;
  for (const id of tissueIds) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tab tissue-tab";
    btn.setAttribute("role", "tab");
    btn.dataset.tissue = id;
    const nice = tissueLabel(id);
    btn.title = nice === id ? id : `${nice} (${id})`;

    const label = document.createElement("span");
    label.className = "tissue-tab-label";
    label.textContent = nice;
    btn.appendChild(label);

    const cache = tissueResults[id];
    if (cache && cache.status === "error") {
      btn.classList.add("is-error");
      btn.title = cache.errorMessage || "Failed to load this tissue";
    } else if (cache && (cache.failedQueryNames.length || cache.failedNames.length)) {
      btn.title = "Some files failed to load for this tissue";
    }

    if (canRemove) {
      const remove = document.createElement("span");
      remove.className = "tissue-tab-remove";
      remove.setAttribute("role", "button");
      remove.setAttribute("aria-label", `Remove ${tissueLabel(id)}`);
      remove.tabIndex = 0;
      remove.title = `Remove ${tissueLabel(id)} and rebuild the network`;
      remove.textContent = "×";
      const onRemove = (evt) => {
        evt.preventDefault();
        evt.stopPropagation();
        removeTissueFromNetwork(id);
      };
      remove.addEventListener("click", onRemove);
      remove.addEventListener("keydown", (evt) => {
        if (evt.key === "Enter" || evt.key === " ") onRemove(evt);
      });
      btn.appendChild(remove);
    }

    btn.addEventListener("click", (evt) => {
      if (evt.target.closest(".tissue-tab-remove")) return;
      setActiveTissue(id);
    });
    tissueTabList.appendChild(btn);
  }
  if (tissueIds.length >= 2) {
    const acrossBtn = document.createElement("button");
    acrossBtn.type = "button";
    acrossBtn.className = "tab tissue-tab tissue-tab-across";
    acrossBtn.setAttribute("role", "tab");
    acrossBtn.dataset.tissue = ACROSS_SCOPE_ID;
    acrossBtn.textContent = "Across tissues";
    acrossBtn.title = acrossViewAvailable()
      ? "Compare selected tissues on one network and heatmap"
      : "Needs two or more tissues with loaded results";
    acrossBtn.setAttribute("aria-disabled", acrossViewAvailable() ? "false" : "true");
    acrossBtn.addEventListener("click", () => {
      if (!acrossViewAvailable()) {
        showError("Across tissues needs two or more tissues with loaded results.");
        return;
      }
      setActiveTissue(ACROSS_SCOPE_ID);
    });
    tissueTabList.appendChild(acrossBtn);
  }
  syncTissueTabSelection();
  updateViewTabsForScope();
}

function isAcrossScope() {
  return activeTissueId === ACROSS_SCOPE_ID;
}

function syncTissueTabSelection() {
  if (!tissueTabList) return;
  tissueTabList.querySelectorAll(".tissue-tab").forEach((btn) => {
    btn.setAttribute("aria-selected", btn.dataset.tissue === activeTissueId ? "true" : "false");
  });
}

function updateViewTabsForScope() {
  const tableTab = el("tab-table");
  const heatmapTab = el("tab-heatmap");
  const pathwaysTab = el("tab-pathways");
  const across = isAcrossScope();
  if (tableTab) {
    tableTab.hidden = across;
    if (across && activeTab === "table") activeTab = "network";
  }
  if (pathwaysTab) {
    pathwaysTab.hidden = across;
    if (across && activeTab === "pathways") activeTab = "network";
  }
  if (heatmapTab) {
    heatmapTab.textContent = across ? "Heatmap" : "Network Heatmap";
    heatmapTab.title = across
      ? "Neighbour × tissue correlation heatmap"
      : "Pathway × pathway heatmap for this tissue";
  }
  const edgeFilter = el("acrossEdgeFilter");
  if (edgeFilter) edgeFilter.hidden = !across;
  syncAcrossEdgeToggleButtons();
  document.querySelectorAll(".view-tab").forEach((btn) => {
    if (btn.hidden) btn.setAttribute("aria-selected", "false");
    else btn.setAttribute("aria-selected", btn.dataset.tab === activeTab ? "true" : "false");
  });
}

function normalizeAcrossEdgeMode(value) {
  const v = String(value || "").toLowerCase();
  if (v === ACROSS_EDGE_FLIP || v === "flips" || v === "signflip" || v === "sign-flip") return ACROSS_EDGE_FLIP;
  if (v === ACROSS_EDGE_SAME || v === "same-sign" || v === "samesign") return ACROSS_EDGE_SAME;
  return ACROSS_EDGE_ALL;
}

function syncAcrossEdgeToggleButtons() {
  document.querySelectorAll(".across-edge-toggle").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.acrossEdges === acrossEdgeMode ? "true" : "false");
  });
}

function setAcrossEdgeMode(mode, rerender = true) {
  acrossEdgeMode = normalizeAcrossEdgeMode(mode);
  syncAcrossEdgeToggleButtons();
  writeUrlState();
  if (rerender && isAcrossScope() && cachedEdges) {
    if (activeTab === "network") renderAll();
    const total = cachedEdges.length;
    const flipN = cachedEdges.filter((e) => e.signFlip).length;
    setStatus(acrossNetworkStatusText(total, flipN, currentlyVisibleEdges().length));
  }
}

function summarizeTissueWarnings(tissueId, result) {
  const bits = [];
  if (result.failedQueryNames.length) {
    bits.push(
      `${result.failedQueryNames.length} query pathway fetch(es) failed and were excluded: ${result.failedQueryNames.join(", ")}`
    );
  }
  if (result.failedNames.length) {
    bits.push(
      `${result.failedNames.length} neighbor fetch(es) failed and were omitted: ${result.failedNames.join(", ")}`
    );
  }
  if (!bits.length) return "";
  return tissueId ? `${tissueId}: ${bits.join(" ")}` : bits.join(" ");
}

function tissueCorrOk(tissueId, abs) {
  const cache = tissueResults[tissueId];
  const corrCutOff = parseFloat(corrSlider.value) || 0;
  const inclusive = Boolean(cache && cache.corrInclusive && !corrManuallyAdjusted);
  return inclusive ? abs + 1e-12 >= corrCutOff : abs > corrCutOff;
}

function upsertAcrossPair(byPair, tissueId, pathwayA, pathwayB, rec) {
  if (!pathwayA || !pathwayB || pathwayA === pathwayB || !rec) return;
  const key = edgePairKey(pathwayA, pathwayB);
  let entry = byPair.get(key);
  if (!entry) {
    entry = {
      pathway_a: pathwayA < pathwayB ? pathwayA : pathwayB,
      pathway_b: pathwayA < pathwayB ? pathwayB : pathwayA,
      byTissue: {},
    };
    byPair.set(key, entry);
  }
  entry.byTissue[tissueId] = withGeneSetMetrics(
    {
      correlation: rec.correlation,
      [pColumn]: rec[pColumn],
      [fdrColumn]: rec[fdrColumn],
    },
    rec
  );
  withGeneSetMetrics(entry, rec);
}

function buildAcrossOverlayEdges() {
  const ids = lastQuery && Array.isArray(lastQuery.tissueIds) ? lastQuery.tissueIds : [];
  const fdrCutOff = INTERNAL_FDR_CUTOFF;
  const queryNames = queryMemberNames();
  const nodeSet = new Set(queryNames);
  for (const tissueId of ids) {
    const cache = tissueResults[tissueId];
    if (!cache || cache.status !== "ok") continue;
    for (const name of cache.neighborNames || []) nodeSet.add(name);
  }

  const byPair = new Map();

  // Neighbour–neighbour (and other induced) edges from each tissue's Top-N graph.
  for (const tissueId of ids) {
    const cache = tissueResults[tissueId];
    if (!cache || cache.status !== "ok" || !Array.isArray(cache.edges)) continue;
    for (const e of cache.edges) {
      if (!passesFdrCutoff(e, fdrCutOff)) continue;
      upsertAcrossPair(byPair, tissueId, e.pathway_a, e.pathway_b, e);
    }
  }

  // Enrich query→neighbour signs from the same seedSlices the Across heatmap uses.
  // Only attach to pathways already in the Top-N union so the graph stays a
  // neighbourhood view, while FDR-significant opposite signs (e.g. NFKB) still
  // mark purple flips when the weak-|r| tissue never ranked that neighbour.
  for (const tissueId of ids) {
    const cache = tissueResults[tissueId];
    if (!cache || cache.status !== "ok" || !cache.seedSlices) continue;
    for (const [seedName, edges] of Object.entries(cache.seedSlices)) {
      if (!queryNames.has(seedName) || !Array.isArray(edges)) continue;
      for (const e of edges) {
        if (!e || !passesFdrCutoff(e, fdrCutOff)) continue;
        const partner = e.pathway_b;
        if (!partner || partner === seedName || !nodeSet.has(partner)) continue;
        const key = edgePairKey(seedName, partner);
        if (!byPair.has(key) && !tissueCorrOk(tissueId, Math.abs(e.correlation))) {
          // New edge only when this tissue itself would show |r| (heatmap-style).
          continue;
        }
        upsertAcrossPair(byPair, tissueId, seedName, partner, e);
      }
    }
  }

  const edges = [];
  for (const rec of byPair.values()) {
    const tissueIds = Object.keys(rec.byTissue);
    let best = null;
    let hasPos = false;
    let hasNeg = false;
    let passesCorrSomewhere = false;
    for (const tissueId of tissueIds) {
      const hit = rec.byTissue[tissueId];
      const abs = Math.abs(hit.correlation);
      if (hit.correlation > 0) hasPos = true;
      if (hit.correlation < 0) hasNeg = true;
      if (tissueCorrOk(tissueId, abs)) passesCorrSomewhere = true;
      if (!best || abs > Math.abs(best.correlation)) best = hit;
    }
    const signFlip = hasPos && hasNeg;
    // Keep edges that pass |r| in at least one tissue, or FDR-significant sign flips.
    if (!passesCorrSomewhere && !signFlip) continue;
    edges.push(
      withGeneSetMetrics(
        {
          pathway_a: rec.pathway_a,
          pathway_b: rec.pathway_b,
          correlation: best ? best.correlation : 0,
          [pColumn]: best ? best[pColumn] : null,
          [fdrColumn]: best ? best[fdrColumn] : null,
          signFlip,
          tissueCount: tissueIds.length,
          byTissue: rec.byTissue,
        },
        best || rec
      )
    );
  }
  edges.sort((a, b) => Number(b.signFlip) - Number(a.signFlip) || Math.abs(b.correlation) - Math.abs(a.correlation));
  return edges;
}

function updateEdgeScaleCaches(edges) {
  let maxAbs = 0;
  let maxJ = 0;
  for (const e of edges || []) {
    const abs = Math.abs(Number(e.correlation));
    if (Number.isFinite(abs) && abs > maxAbs) maxAbs = abs;
    const j = Number(e.jaccard_index);
    if (Number.isFinite(j) && j > maxJ) maxJ = j;
  }
  cachedMaxAbsCorr = maxAbs;
  cachedMaxJaccard = maxJ;
}

function applyAcrossScope() {
  const edges = buildAcrossOverlayEdges();
  cachedEdges = edges;
  updateEdgeScaleCaches(edges);
  if (lastQuery) {
    corrSlider.max = Math.max(1, cachedMaxAbsCorr, lastQuery.corrCutOff);
  }
  hideThresholdBanner();
  const flipN = edges.filter((e) => e.signFlip).length;
  const neighborSet = new Set();
  const queryNames = queryMemberNames();
  for (const e of edges) {
    if (!queryNames.has(e.pathway_a)) neighborSet.add(e.pathway_a);
    if (!queryNames.has(e.pathway_b)) neighborSet.add(e.pathway_b);
  }
  renderResultMeta(
    lastQuery ? lastQuery.selectedCount : flattenQuerySet().length,
    lastQuery ? lastQuery.groupCount : groups.length,
    neighborSet.size,
    edges.length
  );
  setStatus(acrossNetworkStatusText(edges.length, flipN, currentlyVisibleEdges().length));
  if (resultMeta) {
    resultMeta.hidden = false;
    copyLinkButton.hidden = false;
  }
  renderLegend();
  renderAll();
}

function acrossEdgeModeStatusSuffix() {
  if (acrossEdgeMode === ACROSS_EDGE_FLIP) return " Graphic filter: sign flips only.";
  if (acrossEdgeMode === ACROSS_EDGE_SAME) return " Graphic filter: same sign only.";
  return "";
}

function acrossNetworkStatusText(totalEdges, flipN, visibleN) {
  const base = `Across tissues: ${totalEdges} edge(s) in the union of selected tissues; ${flipN} reverse sign between tissues.`;
  const suffix = acrossEdgeModeStatusSuffix();
  if (!suffix || visibleN === totalEdges) return base + suffix;
  return `${base}${suffix} Showing ${visibleN}.`;
}

function applyTissueCache(tissueId) {
  const cache = tissueResults[tissueId];
  if (!cache || cache.status === "error") {
    cachedEdges = [];
    updateEdgeScaleCaches([]);
    resultMeta.hidden = false;
    copyLinkButton.hidden = false;
    resultMeta.textContent = cache && cache.errorMessage ? cache.errorMessage : `No results for ${tissueId}`;
    setStatus(cache && cache.errorMessage ? cache.errorMessage : "");
    hideThresholdBanner();
    renderLegend();
    renderAll();
    return;
  }
  cachedEdges = cache.edges;
  updateEdgeScaleCaches(cache.edges);
  if (lastQuery) {
    corrSlider.max = Math.max(1, cachedMaxAbsCorr, lastQuery.corrCutOff, cache.effectiveCorr || 0);
  }
  applyThresholdUi(cache);
  renderResultMeta(
    lastQuery ? lastQuery.selectedCount : flattenQuerySet().length,
    lastQuery ? lastQuery.groupCount : groups.length,
    cache.neighborNames.length,
    cache.edges.length
  );
  const nSelected = lastQuery ? lastQuery.selectedCount : flattenQuerySet().length;
  const nGroups = lastQuery ? lastQuery.groupCount : groups.length;
  setStatus(
    `${cache.edges.length} edges among ${nSelected + cache.neighborNames.length} pathways (${nSelected} selected across ${nGroups} group(s) + ${cache.neighborNames.length} neighbors) in ${tissueId}.`
  );
  renderLegend();
  renderAll();
}

function setActiveTissue(tissueId, rerender = true) {
  if (tissueId === ACROSS_SCOPE_ID && !acrossViewAvailable()) {
    showError("Across tissues needs two or more tissues with loaded results.");
    return;
  }
  if (tissueId !== activeTissueId) corrManuallyAdjusted = false;
  activeTissueId = tissueId;
  syncTissueTabSelection();
  updateViewTabsForScope();
  if (!rerender) return;
  if (tissueId === ACROSS_SCOPE_ID) applyAcrossScope();
  else applyTissueCache(tissueId);
  writeUrlState();
}
