"use strict";
/* Event wiring and startup (must load last). (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

// ---------- Wire up events ----------
collectionSelect.addEventListener("change", () => {
  closeAllGroupMenus();
  updateLandingCollectionHint();
  if (typeof updateStaleResultsCue === "function") updateStaleResultsCue();
  if (bulkLookupDialog.open) renderBulkLookupResults();
  if (fromGenesDialog.open) {
    fromGenesPrefillKey = null;
    renderFromGenesResults();
  }
  if (landingPathwayInput && document.activeElement === landingPathwayInput) openLandingPathwayMenu();
});
function addComparisonGroup() {
  if (queryBusy) return;
  addGroupRow(makeGroup());
  openSeedsPanel();
}
addGroupButton.addEventListener("click", addComparisonGroup);
if (seedsSummary) {
  seedsSummary.addEventListener("click", (evt) => {
    evt.preventDefault();
    toggleSeedsPanel();
  });
}
if (npCollapseToggle) {
  npCollapseToggle.addEventListener("click", (evt) => {
    evt.preventDefault();
    toggleNetworkParams();
  });
}
topNInput.addEventListener("input", updateFetchCounter);
queryForm.addEventListener("submit", (e) => {
  e.preventDefault();
  onGo();
});
resetButton.addEventListener("click", onReset);
saveNetworkPngButton.addEventListener("click", saveNetworkPng);
saveHeatmapPngButton.addEventListener("click", saveHeatmapPng);
if (saveAcrossPngButton) saveAcrossPngButton.addEventListener("click", saveAcrossPng);
if (exportAcrossCsvButton) exportAcrossCsvButton.addEventListener("click", exportAcrossCsv);
document.querySelectorAll(".across-row-toggle").forEach((btn) => {
  btn.addEventListener("click", () => setAcrossRowMode(btn.dataset.acrossRows));
});
document.querySelectorAll(".across-heat-sign-toggle").forEach((btn) => {
  btn.addEventListener("click", () => setAcrossHeatSignMode(btn.dataset.acrossHeatSigns));
});
document.querySelectorAll(".across-edge-toggle").forEach((btn) => {
  btn.addEventListener("click", () => setAcrossEdgeMode(btn.dataset.acrossEdges));
});
exportCsvButton.addEventListener("click", exportCsv);
if (exportPathwayInfoCsvButton) {
  exportPathwayInfoCsvButton.addEventListener("click", exportPathwayInfoCsv);
}
copyPathwaysButton.addEventListener("click", copyVisiblePathways);
copyGenesButton.addEventListener("click", copyVisiblePathwayGenes);
copyPathwayGenesButton.addEventListener("click", () => {
  const symbols = pathwayGeneSymbols(genesDialogPathway);
  if (symbols.length === 0) {
    showError("No genes to copy for this pathway.");
    return;
  }
  copyText(symbols.join("\n"), copyPathwayGenesButton, "Copy genes");
});
if (copyInterestGenesButton) {
  copyInterestGenesButton.addEventListener("click", () => {
    const symbols = pathwayInterestHits(genesDialogPathway).map((h) => h.symbol).filter(Boolean);
    if (symbols.length === 0) {
      showError("No matching genes of interest in this pathway.");
      return;
    }
    copyText(symbols.join("\n"), copyInterestGenesButton, "Copy matches");
  });
}
genesDialogClose.addEventListener("click", () => genesDialog.close());
copyPathwayLinksButton.addEventListener("click", () => {
  copyConnections(linksDialogPathway, copyPathwayLinksButton);
});
linksDialogClose.addEventListener("click", () => linksDialog.close());
if (overlapDialogClose) overlapDialogClose.addEventListener("click", () => overlapDialog.close());
if (saveOverlapPngButton) saveOverlapPngButton.addEventListener("click", saveOverlapPng);
el("edgeTable").addEventListener("click", (evt) => {
  const btn = evt.target.closest("[data-pathway]");
  if (btn) openPathwayGenes(btn.dataset.pathway);
});
copyLinkButton.addEventListener("click", copyShareLink);
corrSlider.addEventListener("input", onSliderChange);
if (overlapSlider) overlapSlider.addEventListener("input", onSliderChange);
if (jaccardSlider) jaccardSlider.addEventListener("input", onSliderChange);
if (corrCutoffInput) {
  corrCutoffInput.addEventListener("change", onCorrCutoffInputChange);
  corrCutoffInput.addEventListener("input", onCorrCutoffInputChange);
}
if (overlapCutoffInput) {
  overlapCutoffInput.addEventListener("change", onGeneSetCutoffInputChange);
  overlapCutoffInput.addEventListener("input", onGeneSetCutoffInputChange);
}
if (jaccardCutoffInput) {
  jaccardCutoffInput.addEventListener("change", onGeneSetCutoffInputChange);
  jaccardCutoffInput.addEventListener("input", onGeneSetCutoffInputChange);
}
if (thresholdBannerClose) {
  thresholdBannerClose.addEventListener("click", hideThresholdBanner);
}
layoutSelect.addEventListener("change", applyLayout);
if (clusterWeightSelect) {
  clusterWeightSelect.addEventListener("change", () => {
    setClusterWeightMode(clusterWeightSelect.value, true);
  });
}
if (clusterMethodSelect) {
  clusterMethodSelect.addEventListener("change", () => {
    setClusterMethod(clusterMethodSelect.value, true);
  });
}
if (clusterLabelsToggle) {
  clusterLabelsToggle.addEventListener("click", () => {
    setClusterLabelsVisible(!showClusterLabels, true);
  });
}
if (edgeContrastToggle) {
  syncEdgeContrastToggle();
  edgeContrastToggle.addEventListener("click", () => {
    setEdgeContrastScale(!edgeContrastScale, true);
  });
}
document.querySelectorAll(".color-toggle").forEach((btn) => {
  btn.addEventListener("click", () => setColorBy(btn.dataset.color));
});
document.querySelectorAll(".name-toggle").forEach((btn) => {
  btn.addEventListener("click", () => setFullNodeNames(btn.dataset.names === "full"));
});
document.querySelectorAll(".size-toggle").forEach((btn) => {
  btn.addEventListener("click", () => setNodeLabelSize(btn.dataset.size));
});
document.querySelectorAll(".font-toggle").forEach((btn) => {
  btn.addEventListener("click", () => setNodeLabelFont(btn.dataset.font));
});
function setInterestPanelOpen(open) {
  if (!interestGenesPanel) return;
  if (open) setGraphicOptionsOpen(false);
  interestGenesPanel.hidden = !open;
  if (interestSearchButton) {
    interestSearchButton.setAttribute("aria-expanded", open ? "true" : "false");
  }
  if (open && interestGenesList) interestGenesList.focus();
}

if (interestSearchButton && interestGenesPanel) {
  interestSearchButton.addEventListener("click", () => {
    closeGraphAddMenu();
    setInterestPanelOpen(interestGenesPanel.hidden);
  });
}
if (interestGenesClose) {
  interestGenesClose.addEventListener("click", () => setInterestPanelOpen(false));
}
const graphSortEdgesBtn = el("graphSortEdgesBtn");
if (graphSortEdgesBtn) graphSortEdgesBtn.addEventListener("click", toggleGraphEdgesSort);

graphShowAll.addEventListener("click", () => {
  hiddenGraphNames = new Set();
  renderAll();
});
graphAddInput.addEventListener("focus", openGraphAddMenu);
graphAddInput.addEventListener("input", openGraphAddMenu);
graphAddInput.addEventListener("keydown", (evt) => {
  if (evt.key === "ArrowDown") {
    evt.preventDefault();
    if (graphAddMenu.hidden) openGraphAddMenu();
    if (graphAddItems.length) {
      graphAddIndex = (graphAddIndex + 1) % graphAddItems.length;
      highlightGraphAddItem();
    }
  } else if (evt.key === "ArrowUp") {
    evt.preventDefault();
    if (graphAddItems.length) {
      graphAddIndex = (graphAddIndex - 1 + graphAddItems.length) % graphAddItems.length;
      highlightGraphAddItem();
    }
  } else if (evt.key === "Enter") {
    evt.preventDefault();
    submitGraphAddFromInput();
  } else if (evt.key === "Escape") {
    evt.preventDefault();
    evt.stopPropagation();
    closeGraphAddMenu();
  }
});
graphAddButton.addEventListener("click", submitGraphAddFromInput);
if (interestGenesApply) interestGenesApply.addEventListener("click", applyInterestOverlay);
if (interestGenesFromLookup) interestGenesFromLookup.addEventListener("click", useFromGenesListForInterest);
if (interestGenesClear) interestGenesClear.addEventListener("click", onClearInterest);
el("cyZoomIn").addEventListener("click", () => zoomNetwork(1.25));
el("cyZoomOut").addEventListener("click", () => zoomNetwork(0.8));
el("cyFit").addEventListener("click", fitNetwork);
if (citeButton && citeDialog) {
  citeButton.addEventListener("click", () => citeDialog.showModal());
}
aboutButton.addEventListener("click", () => aboutDialog.showModal());
if (footerAboutButton && aboutDialog) {
  footerAboutButton.addEventListener("click", () => aboutDialog.showModal());
}
bulkLookupTerms.addEventListener("input", renderBulkLookupResults);
document.querySelectorAll('input[name="bulkLookupMode"]').forEach((radio) => {
  radio.addEventListener("change", renderBulkLookupResults);
});
bulkLookupSelectAll.addEventListener("click", () => setVisibleBulkSelection(true));
bulkLookupClearVisible.addEventListener("click", () => setVisibleBulkSelection(false));
bulkLookupDone.addEventListener("click", (evt) => {
  evt.stopPropagation();
  const keepSeeds = seedsPanel && !seedsPanel.hidden;
  bulkLookupDialog.close();
  if (keepSeeds) openSeedsPanel();
});
bulkLookupDialog.addEventListener("close", () => {
  bulkLookupGroup = null;
  bulkLookupItems = [];
  bulkLookupList.innerHTML = "";
});
fromGenesList.addEventListener("input", () => {
  renderFromGenesResults();
});
document.querySelectorAll(".from-genes-example").forEach((btn) => {
  btn.addEventListener("click", () => {
    const genes = (btn.dataset.genes || "").trim().split(/\s+/).filter(Boolean);
    fromGenesList.value = genes.join("\n");
    renderFromGenesResults();
    fromGenesList.focus();
  });
});
fromGenesQCutoff.addEventListener("input", () => {
  renderFromGenesResults();
});
fromGenesSelectAll.addEventListener("click", () => setVisibleFromGenesSelection(true));
fromGenesClearVisible.addEventListener("click", () => setVisibleFromGenesSelection(false));
fromGenesDone.addEventListener("click", (evt) => {
  evt.stopPropagation();
  const keepSeeds = seedsPanel && !seedsPanel.hidden;
  fromGenesDialog.close();
  if (keepSeeds) openSeedsPanel();
});
if (fromGenesBuild) {
  fromGenesBuild.addEventListener("click", () => {
    buildFromGenesDialog();
  });
}
fromGenesDialog.addEventListener("close", () => {
  fromGenesGroup = null;
  fromGenesItems = [];
  lastFromGenesHits = [];
  fromGenesPrefillKey = null;
  fromGenesSortKey = "q";
  fromGenesSortDir = "asc";
  fromGenesTableBody.innerHTML = "";
});
fromGenesTable.querySelector("thead").addEventListener("click", onFromGenesSortClick);
el("errorDismiss").addEventListener("click", clearError);
document.querySelectorAll(".view-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (btn.hidden) return;
    setActiveTab(btn.dataset.tab);
    writeUrlState();
  });
});

document.addEventListener("click", (evt) => {
  for (const g of groups) {
    if (g.combobox && !g.combobox.containerEl.contains(evt.target)) closeGroupMenu(g);
  }
  if (landingPathwayCb && landingPathwayCb.containerEl && !landingPathwayCb.containerEl.contains(evt.target)) {
    closeLandingPathwayMenu();
  }
  if (tissueCombobox && !tissueCombobox.contains(evt.target)) closeTissueMenu();
  if (el("graphAddInput") && !el("graphAddInput").closest(".graph-add").contains(evt.target)) {
    closeGraphAddMenu();
  }
});

tissueSummary.addEventListener("click", (evt) => {
  evt.preventDefault();
  if (tissueMenu.hidden) openTissueMenu();
  else closeTissueMenu();
});
tissueSummary.addEventListener("keydown", (evt) => {
  if (evt.key === "ArrowDown" || evt.key === "ArrowUp") {
    evt.preventDefault();
    if (tissueMenu.hidden) openTissueMenu();
  }
});
tissueFilter.addEventListener("input", renderTissueMenu);
tissueFilter.addEventListener("keydown", (evt) => {
  if (tissueMenu.hidden && (evt.key === "ArrowDown" || evt.key === "ArrowUp")) {
    openTissueMenu();
  }
  if (evt.key === "Escape") {
    evt.preventDefault();
    closeTissueMenu();
    tissueSummary.focus();
    return;
  }
  if (tissueMenu.hidden) return;
  if (evt.key === "ArrowDown") {
    evt.preventDefault();
    tissueMenuIndex = Math.min(tissueMenuItems.length - 1, tissueMenuIndex + 1);
    highlightTissueItem();
  } else if (evt.key === "ArrowUp") {
    evt.preventDefault();
    tissueMenuIndex = Math.max(0, tissueMenuIndex - 1);
    highlightTissueItem();
  } else if (evt.key === "Enter") {
    evt.preventDefault();
    if (tissueMenuItems.length === 0) return;
    const idx = tissueMenuIndex >= 0 ? tissueMenuIndex : 0;
    const item = tissueMenuItems[idx];
    if (item) toggleTissue(item.dataset.tissue);
  } else if (evt.key === " ") {
    if (tissueMenuIndex >= 0 && tissueMenuItems[tissueMenuIndex]) {
      evt.preventDefault();
      toggleTissue(tissueMenuItems[tissueMenuIndex].dataset.tissue);
    }
  }
});

function splitExamplePathways(value) {
  return (value || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function applyExampleChip(btn) {
  if (queryBusy) return;
  const groups = [];
  const first = btn.dataset.pathways
    ? splitExamplePathways(btn.dataset.pathways)
    : btn.dataset.pathway
      ? [btn.dataset.pathway]
      : [];
  if (first.length) groups.push({ name: btn.dataset.groupName || "", pathways: first });
  const second = splitExamplePathways(btn.dataset.pathways2 || btn.dataset["pathways-2"]);
  if (second.length) {
    groups.push({
      name: btn.dataset.groupName2 || btn.dataset["groupName-2"] || "",
      pathways: second,
    });
  }
  if (groups.length === 0) return;
  const topN = btn.dataset.topN === undefined || btn.dataset.topN === "" ? null : Number(btn.dataset.topN);
  const corr = btn.dataset.corr === undefined || btn.dataset.corr === "" ? null : Number(btn.dataset.corr);
  loadExample({ groups, collection: btn.dataset.collection, topN, corr });
}

if (landingBulkKeywords) {
  landingBulkKeywords.addEventListener("click", () => openBulkLookup(landingTargetGroup()));
}
if (landingBulkGenes) {
  landingBulkGenes.addEventListener("click", () => openFromGenes(landingTargetGroup()));
}
if (exploreIntro) {
  exploreIntro.addEventListener("click", (evt) => {
    const btn = evt.target.closest(".example-chip[data-pathway], .example-chip[data-pathways]");
    if (btn && exploreIntro.contains(btn)) applyExampleChip(btn);
  });
}
// The same example networks, in the parameters panel; clicking one builds it straight away.
if (panelExamples && exploreIntro) {
  for (const chip of exploreIntro.querySelectorAll(".example-chip[data-pathway], .example-chip[data-pathways]")) {
    const btn = chip.cloneNode(true);
    btn.className = "np-link np-example";
    panelExamples.appendChild(btn);
  }
  panelExamples.addEventListener("click", (evt) => {
    const btn = evt.target.closest(".np-example");
    if (btn && panelExamples.contains(btn)) applyExampleChip(btn);
  });
}
if (landingKeywordSelectAll) landingKeywordSelectAll.addEventListener("click", () => setVisibleLandingKeywordSelection(true));
if (landingKeywordClearVisible) landingKeywordClearVisible.addEventListener("click", () => setVisibleLandingKeywordSelection(false));
document.querySelectorAll(".landing-keyword-example").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!landingPathwayInput) return;
    landingPathwayInput.value = btn.dataset.terms || "";
    setStartMode("pathways", true);
    openLandingPathwayMenu();
    landingPathwayInput.focus();
  });
});
if (landingGenesFind) landingGenesFind.addEventListener("click", () => renderLandingGenes());
if (landingGenesSelectAll) landingGenesSelectAll.addEventListener("click", () => setVisibleLandingGeneSelection(true));
if (landingGenesClearVisible) landingGenesClearVisible.addEventListener("click", () => setVisibleLandingGeneSelection(false));
if (landingGenesTable) landingGenesTable.querySelector("thead").addEventListener("click", onLandingGeneSortClick);
if (landingScoresFind) landingScoresFind.addEventListener("click", () => renderLandingScores());
if (landingScoresSelectAll) landingScoresSelectAll.addEventListener("click", () => setVisibleLandingScoreSelection(true));
if (landingScoresClearVisible) landingScoresClearVisible.addEventListener("click", () => setVisibleLandingScoreSelection(false));
if (landingScoresAdd) {
  landingScoresAdd.addEventListener("click", () => {
    const added = addLandingScoreSelection();
    if (added === 0 && landingScoresStatus) {
      landingScoresStatus.textContent = landingScoreChecked.size
        ? "Those pathways are already in the query."
        : "Select one or more pathways, then Add selected.";
    }
  });
}
if (landingScoresBuild) landingScoresBuild.addEventListener("click", () => buildFromLandingScores());
if (landingScoresTable) landingScoresTable.querySelector("thead").addEventListener("click", onLandingScoreSortClick);
document.querySelectorAll(".landing-score-example").forEach((btn) => {
  btn.addEventListener("click", () => {
    const pairs = (btn.dataset.scores || "").split(";").map((part) => part.trim()).filter(Boolean);
    if (landingScoresList) {
      landingScoresList.value = ["gene\tscore", ...pairs.map((pair) => pair.replace(",", "\t"))].join("\n");
    }
    renderLandingScores();
    if (landingScoresList) landingScoresList.focus();
  });
});
document.querySelectorAll(".landing-gene-example").forEach((btn) => {
  btn.addEventListener("click", () => {
    const genes = (btn.dataset.genes || "").trim().split(/\s+/).filter(Boolean);
    if (landingGenesList) landingGenesList.value = genes.join("\n");
    renderLandingGenes();
    if (landingGenesList) landingGenesList.focus();
  });
});

attachLandingPathwayEvents();
attachModulesPanelEvents();
attachResultsLayoutEvents();
setHomeLink();
resetGroups();
updateLandingState();
init();
