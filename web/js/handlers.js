"use strict";
/* Go / Reset / example loaders / share-link handlers. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

// ---------- GO / Reset handlers ----------
async function onGo() {
  if (queryBusy) return;
  queryBusy = true;
  clearError();
  closeAllGroupMenus();
  closeTissueMenu();
  closeSeedsPanel();
  if (!pathwayIndexData) {
    queryBusy = false;
    showError("Pathway index is still loading.");
    updateLandingState();
    return;
  }
  const querySet = flattenQuerySet();
  if (querySet.length === 0) {
    queryBusy = false;
    showError("Add at least one pathway to a group before running Explore.");
    updateLandingState();
    return;
  }
  const tissueIds = selectedTissueIds();
  if (tissueIds.length === 0) {
    queryBusy = false;
    showError("Select at least one tissue before running Explore.");
    updateLandingState();
    return;
  }
  const topN = Math.max(0, parseInt(topNInput.value, 10) || 0);
  const corrCutOff = parseFloat(corrCutoffInput.value) || 0;
  const overlapCutOff = readGeneSetCutoff(overlapCutoffInput, 0);
  const jaccardCutOff = readGeneSetCutoff(jaccardCutoffInput, 0);
  const fdrCutOff = INTERNAL_FDR_CUTOFF;

  const perTissue = querySet.length + topN;
  const totalFetches = perTissue * tissueIds.length;
  if (!usesParquetApi() && totalFetches > MAX_TOTAL_FETCHES) {
    queryBusy = false;
    showError(
      `This query would fetch ${totalFetches} files (${tissueIds.length} tissue(s) × (${querySet.length} selected pathway(s) + topN ${topN})), above the ${MAX_TOTAL_FETCHES}-file limit. Reduce the number of tissues, selected pathways, or topN.`
    );
    updateLandingState();
    return;
  }

  corrManuallyAdjusted = false;
  hideThresholdBanner();
  lastQueryTiming = null;
  const backendLabel = usesParquetApi() ? "parquet-api" : "json";
  let tissuesDone = 0;
  const reportQueryProgress = (tissueId, phase) => {
    const tissueBit = tissueIds.length > 1 ? ` · ${tissuesDone}/${tissueIds.length} tissues` : "";
    const label = tissueLabel(tissueId);
    setStatus(`${phase} ${label}${tissueBit} (${backendLabel})…`);
  };
  setBusy(true);
  setStatus(
    tissueIds.length === 1
      ? `Starting query via ${backendLabel}…`
      : `Starting query for ${tissueIds.length} tissues via ${backendLabel}…`
  );
  const queryStartedAt = performance.now();
  try {
    const settled = await Promise.all(
      tissueIds.map(async (tissueId) => {
        try {
          reportQueryProgress(tissueId, "Querying");
          const result = await runExploreQuery(querySet, topN, corrCutOff, fdrCutOff, tissueId);
          tissuesDone += 1;
          reportQueryProgress(tissueId, "Loaded");
          const threshold = result.threshold || defaultThresholdMeta(corrCutOff);
          return {
            tissueId,
            status: "ok",
            edges: result.edges,
            neighborNames: result.neighborNames,
            extraNames: [],
            seedSlices: result.seedSlices || {},
            failedQueryNames: result.failedQueryNames,
            failedNames: result.failedNames,
            maxAbsCorr: result.edges.reduce((m, e) => Math.max(m, Math.abs(e.correlation)), 0),
            errorMessage: "",
            requestedCorr: threshold.requestedCorr,
            effectiveCorr: threshold.effectiveCorr,
            corrInclusive: threshold.inclusive,
            thresholdMessage: threshold.message,
            thresholdKind: threshold.kind,
            timing: result.timing || null,
          };
        } catch (err) {
          tissuesDone += 1;
          reportQueryProgress(tissueId, "Failed");
          return {
            tissueId,
            status: "error",
            edges: [],
            neighborNames: [],
            extraNames: [],
            seedSlices: {},
            failedQueryNames: [],
            failedNames: [],
            maxAbsCorr: 0,
            errorMessage: err.message,
            requestedCorr: corrCutOff,
            effectiveCorr: corrCutOff,
            corrInclusive: false,
            thresholdMessage: "",
            thresholdKind: "ok",
            timing: null,
          };
        }
      })
    );

    const perTissueTiming = settled.map((item) => item.timing).filter(Boolean);
    lastQueryTiming = {
      backend: backendLabel,
      tissueCount: tissueIds.length,
      requests: perTissueTiming.reduce((n, t) => n + (t.requests || 0), 0),
      totalMs: Math.round(performance.now() - queryStartedAt),
      perTissue: perTissueTiming,
    };
    try {
      console.info("[pcxn] query timing", lastQueryTiming);
    } catch (_) {
      /* ignore */
    }

    tissueResults = {};
    const warnings = [];
    for (const item of settled) {
      tissueResults[item.tissueId] = item;
      if (item.status === "error") {
        warnings.push(`${item.tissueId}: ${item.errorMessage}`);
      } else {
        const warn = summarizeTissueWarnings(item.tissueId, item);
        if (warn) warnings.push(warn);
      }
    }
    if (warnings.length) showError(warnings.join(" "));

    const firstOk = tissueIds.find((id) => tissueResults[id].status === "ok");
    if (!firstOk) {
      showError(`Query failed for every selected tissue. ${warnings.join(" ")}`);
      setStatus("");
      return;
    }

    hiddenGraphNames = new Set();
    lastQuery = {
      groupByName: buildGroupByNameMap(),
      groups: groups.map((g) => ({
        id: g.id,
        name: g.name && g.name.trim() ? g.name.trim() : g.name,
        color: g.color,
        letter: g.letter,
        pathways: g.pathways.map((p) => p.pathway_name),
      })),
      corrCutOff,
      fdrCutOff,
      overlapCutOff,
      jaccardCutOff,
      selectedCount: querySet.length,
      groupCount: groups.length,
      tissueIds,
      topN,
      collection: collectionSelect.value || "",
      backgroundId: activeBackgroundId || "",
    };

    // Sliders default to 0–1; widen |r| if this query's cutoffs fall outside that.
    const firstCache = tissueResults[firstOk];
    corrSlider.max = Math.max(1, firstCache.maxAbsCorr, corrCutOff, firstCache.effectiveCorr || 0);
    if (overlapSlider) overlapSlider.value = String(overlapCutOff);
    if (jaccardSlider) jaccardSlider.value = String(jaccardCutOff);
    if (overlapCutoffInput) overlapCutoffInput.value = String(overlapCutOff);
    if (jaccardCutoffInput) jaccardCutoffInput.value = String(jaccardCutOff);
    updateSliderLabels();
    liveFilters.hidden = false;
    showResults(true);
    renderTissueTabs(tissueIds);
    let nextTab = "network";
    if (pendingUrlTab) {
      nextTab = pendingUrlTab;
      pendingUrlTab = null;
    }
    if (nextTab === "across") nextTab = "heatmap";
    if (nextTab === "table" && pendingAcrossScope) nextTab = "network";
    const wantAcross = pendingAcrossScope && tissueIds.length >= 2 && acrossViewAvailable();
    pendingAcrossScope = false;
    activeTab =
      nextTab === "table" || nextTab === "heatmap" || nextTab === "network" || nextTab === "pathways"
        ? nextTab
        : "network";
    if (wantAcross) {
      activeTissueId = ACROSS_SCOPE_ID;
      syncTissueTabSelection();
      updateViewTabsForScope();
      writeUrlState();
      applyAcrossScope();
    } else {
      setActiveTissue(firstOk, false);
      writeUrlState();
      applyTissueCache(firstOk);
    }
  } catch (err) {
    showError(`Query failed: ${err.message}`);
    setStatus("");
  } finally {
    setBusy(false);
    if (!results || results.hidden) updateLandingState();
    if (typeof updateStaleResultsCue === "function") updateStaleResultsCue();
  }
}

async function onReset() {
  if (queryBusy) return;
  clearError();
  closeAllGroupMenus();
  closeTissueMenu();
  closeSeedsPanel();
  clearInterestState();
  setInterestPanelOpen(false);
  setClusterLabelsVisible(false, false);
  setFullNodeNames(true);
  colorBy = "group";
  syncColorToggleButtons();
  setNodeLabelSize("medium");
  setNodeLabelFont("sans");
  if (layoutSelect) layoutSelect.value = "fcose";
  resetGroups();
  collectionSelect.value = "";
  topNInput.value = 10;
  corrCutoffInput.value = 0.5;
  if (overlapCutoffInput) overlapCutoffInput.value = "0";
  if (jaccardCutoffInput) jaccardCutoffInput.value = "0";
  if (overlapSlider) overlapSlider.value = "0";
  if (jaccardSlider) jaccardSlider.value = "0";
  updateLandingCollectionHint();
  lastQuery = null;
  corrManuallyAdjusted = false;
  hideThresholdBanner();
  hiddenGraphNames = new Set();
  closeGraphAddMenu();
  selectedModuleId = null;
  selectedGraphPathway = null;
  setGraphicOptionsOpen(false);
  setTissueEditOpen(false);
  hideTissueUndo();
  selectedPanelGene = null;
  modulesPanelData = null;
  cachedEdges = null;
  updateEdgeScaleCaches([]);
  lastPathwayClustering = null;
  tissueResults = {};
  activeTissueId = null;
  tissueTabList.innerHTML = "";
  tissueTabList.hidden = true;
  const defaults = defaultTissueIds();
  setTissueChecks(defaults);
  const ref = referenceTissueId(defaults);
  if (ref && ref !== currentTissueId) {
    await loadTissue(ref);
  }
  liveFilters.hidden = true;
  resultMeta.hidden = true;
  copyLinkButton.hidden = true;
  resultMeta.textContent = "";
  legendEl.innerHTML = "";
  setStatus("");
  nodeInfo.textContent = "";
  if (landingPathwayInput) landingPathwayInput.value = "";
  if (landingKeywordTerms) landingKeywordTerms.value = "";
  if (landingGenesList) landingGenesList.value = "";
  if (landingGenesQCutoff) landingGenesQCutoff.value = "0.05";
  if (landingGenesStatus) landingGenesStatus.textContent = "";
  if (landingGenesCount) landingGenesCount.textContent = "";
  if (landingGenesTableBody) landingGenesTableBody.innerHTML = "";
  if (landingScoresList) landingScoresList.value = "";
  if (landingScoresQCutoff) landingScoresQCutoff.value = "0.05";
  if (landingScoresStatus) landingScoresStatus.textContent = "";
  if (landingScoresCount) landingScoresCount.textContent = "";
  if (landingScoresTableBody) landingScoresTableBody.innerHTML = "";
  landingKeywordItems = [];
  landingGeneItems = [];
  lastLandingGeneHits = [];
  landingGeneChecked = new Set();
  landingScoreItems = [];
  lastLandingScoreHits = [];
  landingScoreChecked = new Set();
  clearScoreOverlay();
  if (landingKeywordList) landingKeywordList.innerHTML = "";
  showResults(false);
  networkSection.hidden = true;
  heatmapSection.hidden = true;
  if (acrossSection) acrossSection.hidden = true;
  tableSection.hidden = true;
  acrossMatrix = null;
  acrossHitCells = [];
  if (acrossTooltip) acrossTooltip.hidden = true;
  updateAcrossTabEnabled();
  writeUrlState();
  if (cy) {
    cy.destroy();
    cy = null;
  }
  if (dataTable) {
    dataTable.destroy();
    el("edgeTable").querySelector("tbody").innerHTML = "";
    dataTable = null;
  }
}

function resolveExamplePathway(pathwayName) {
  return (
    findPathwayByName(pathwayName) ||
    (pathwayName.startsWith("Pathway.") ? null : findPathwayByName(`Pathway.${pathwayName}`))
  );
}

function fillExampleGroup(group, pathwayNames, groupName) {
  if (groupName) {
    group.name = groupName;
    const nameInput = group.rowEl && group.rowEl.querySelector(".group-name-input");
    if (nameInput) nameInput.value = groupName;
  }
  group.pathways = [];
  for (const pathwayName of pathwayNames) {
    const entry = resolveExamplePathway(pathwayName);
    if (entry && !allChippedNames().has(entry.pathway_name)) {
      group.pathways.push(entry);
    }
  }
  renderChips(group);
}

function loadExample(spec, collection, groupName) {
  if (queryBusy) return;
  if (!pathwayIndexData) {
    showError("Pathway catalog is still loading. Wait a moment, then click the example again.");
    return;
  }
  if (Array.isArray(spec) || typeof spec === "string") {
    spec = {
      groups: [{ name: groupName || "", pathways: Array.isArray(spec) ? spec : [spec] }],
      collection,
    };
  }
  if (spec.collection) {
    if (collectionSelect.querySelector(`option[value="${CSS.escape(spec.collection)}"]`)) {
      collectionSelect.value = spec.collection;
    }
  } else {
    collectionSelect.value = "";
  }
  topNInput.value = spec.topN != null && Number.isFinite(Number(spec.topN)) ? String(spec.topN) : "10";
  corrCutoffInput.value =
    spec.corr != null && Number.isFinite(Number(spec.corr)) ? String(spec.corr) : "0.5";
  const payloads = (spec.groups || []).filter((g) => g && (g.pathways || []).length);
  if (payloads.length === 0) return;
  showResults(false);
  clearAllGroupRows();
  for (const gp of payloads) {
    const group = makeGroup();
    addGroupRow(group);
    fillExampleGroup(group, gp.pathways, gp.name);
  }
  if (flattenQuerySet().length === 0) {
    showError("Could not add those example pathways. Wait until the catalog finishes loading, then try again.");
    updateLandingState();
    return;
  }
  const single =
    payloads.length === 1 && (payloads[0].pathways || []).length === 1
      ? resolveExamplePathway(payloads[0].pathways[0])
      : null;
  if (landingPathwayInput) {
    landingPathwayInput.value = single ? single.pathway_name : "";
  }
  updateRemoveButtonsVisibility();
  updateFetchCounter();
  updateLandingCollectionHint();
  updateLandingState();
  writeUrlState();
  if (groups.length > 1) openSeedsPanel();
  else closeSeedsPanel();
  onGo();
}

async function copyShareLink() {
  writeUrlState();
  const url = window.location.href;
  try {
    await navigator.clipboard.writeText(url);
    copyLinkButton.textContent = "Copied";
    setTimeout(() => {
      copyLinkButton.textContent = "Copy link";
    }, 1400);
  } catch {
    showError(`Could not copy automatically. URL: ${url}`);
  }
}
