"use strict";
/* Results page layout: count line, tissue editor, side panels, selection bar, downloads. (part of the PCxN Explore
app; classic script, shares the global scope - see index.html for load order). */

function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

// ---------- Count line under the heading ----------
function updateResultMeta() {
  if (!lastQuery || !resultMeta) return;
  copyLinkButton.hidden = false;
  resultMeta.hidden = false;
  const cache = activeTissueCache();
  if (!isAcrossScope() && (!cache || cache.status === "error")) return; // applyTissueCache already shows the error text
  const visible = currentlyVisibleEdges();
  const shown = graphRosterEntries().filter((row) => !row.hidden);
  const count = (kind) => shown.filter((row) => row.roleKind === kind).length;
  const groupCount = lastQuery.groups.filter((g) => g.pathways.length).length;
  let text = `${plural(count("selected"), "pathway")} in ${plural(groupCount, "group")}`;
  if (count("neighbor")) text += ` plus ${plural(count("neighbor"), "neighbor")}`;
  if (count("added")) text += ` plus ${count("added")} added`;
  text += `. ${visible.length} of ${plural((cachedEdges || []).length, "edge")} shown`;
  if (isAcrossScope()) {
    text = `Comparing ${lastQuery.tissueIds.length} tissues: ${text}, ${visible.filter((e) => e.signFlip).length} change sign between tissues`;
  }
  resultMeta.textContent = `${text}.`;
}

// ---------- One set of cutoff sliders, shown at the top of whichever view is open ----------
function placeCutoffSliders() {
  const section = isAcrossScope() && activeTab === "heatmap"
    ? acrossSection
    : { network: networkSection, table: tableSection, heatmap: heatmapSection, pathways: pathwaysSection }[activeTab];
  const slot = section && section.querySelector(".cutoff-slot");
  if (slot && liveFilters.parentElement !== slot) slot.appendChild(liveFilters);
}

// The cutoffs the network was built with. |r| can be lower than requested, see thresholds.js.
function builtCutoffs() {
  const cache = activeTissueCache();
  const corr = cache && cache.effectiveCorr != null ? cache.effectiveCorr : lastQuery.corrCutOff;
  return [corr, lastQuery.overlapCutOff, lastQuery.jaccardCutOff];
}

function updateCutoffReset() {
  if (!lastQuery) return;
  const built = builtCutoffs();
  const moved = [corrSlider, overlapSlider, jaccardSlider].some((s, i) => Math.abs(Number(s.value) - built[i]) > 0.005);
  el("cutoffReset").style.visibility = moved ? "visible" : "hidden";
}

function resetCutoffs() {
  const [corr, overlap, jaccard] = builtCutoffs();
  corrSlider.value = String(corr);
  overlapSlider.value = String(overlap);
  jaccardSlider.value = String(jaccard);
  corrCutoffInput.value = corrSlider.value;
  overlapCutoffInput.value = overlapSlider.value;
  jaccardCutoffInput.value = jaccardSlider.value;
  corrManuallyAdjusted = false;
  updateSliderLabels();
  writeUrlState();
  if (isAcrossScope()) applyAcrossScope();
  else applyTissueCache(activeTissueId);
}

// ---------- Right column: Graphic options and gene search ----------
function setGraphicOptionsOpen(open) {
  el("graphicOptionsPanel").hidden = !open;
  el("graphicOptionsButton").setAttribute("aria-expanded", String(open));
  if (open) setInterestPanelOpen(false);
}

function groupsBuildKey(groupList) {
  return JSON.stringify(
    (groupList || []).map((g) => ({
      name: g && g.name && String(g.name).trim() ? String(g.name).trim() : "",
      pathways: ((g && g.pathways) || [])
        .map((p) => (typeof p === "string" ? p : p && p.pathway_name))
        .filter(Boolean)
        .slice()
        .sort(),
    }))
  );
}

function staleBuildChanges() {
  if (!lastQuery || !results || results.hidden) return [];
  const changes = [];
  const topN = Math.max(0, parseInt(topNInput.value, 10) || 0);
  if (topN !== Number(lastQuery.topN)) changes.push("Top N");
  const builtTissues = (lastQuery.tissueIds || []).slice().sort().join(",");
  const formTissues = selectedTissueIds().slice().sort().join(",");
  if (builtTissues !== formTissues) changes.push("tissue");
  if ((collectionSelect.value || "") !== (lastQuery.collection || "")) changes.push("collection");
  if ((activeBackgroundId || "") !== (lastQuery.backgroundId || "")) changes.push("background");
  if (groupsBuildKey(groups) !== groupsBuildKey(lastQuery.groups)) changes.push("pathways");
  return changes;
}

function updateStaleResultsCue() {
  const banner = el("staleResultsBanner");
  const changes = queryBusy ? [] : staleBuildChanges();
  const stale = changes.length > 0;
  if (goButton) goButton.classList.toggle("is-stale", stale);
  if (!banner) return;
  if (!stale) {
    banner.hidden = true;
    banner.textContent = "";
    return;
  }
  const listed = changes.length === 1
    ? changes[0]
    : `${changes.slice(0, -1).join(", ")} and ${changes[changes.length - 1]}`;
  banner.hidden = false;
  banner.textContent = `These results are out of date because ${listed} changed. Build network again.`;
}

// ---------- Selection bar above the graph ----------
let selectedGraphPathway = null;

function renderNodeInfo() {
  nodeInfo.classList.remove("is-active");
  let text = "Select a pathway in the graph or the list to see its links.";
  if (selectedGraphPathway) {
    const node = isCyLive() ? cy.getElementById(selectedGraphPathway) : null;
    const linked = node && node.nonempty() ? node.neighborhood("node").length : 0;
    const flips = node && node.nonempty() ? node.connectedEdges("[?signFlip]").length : 0;
    const score = pathwayScoreRecord(selectedGraphPathway);
    text = `Showing ${pathwayLabel(selectedGraphPathway)} and its ${plural(linked, "linked pathway")}.`;
    if (flips) text += ` ${plural(flips, "link")} ${flips === 1 ? "changes" : "change"} sign between tissues.`;
    if (score) text += ` AUC ${formatAuc(score.auc)} · z ${formatZ(score.z)} · q ${formatQValue(score.q)}`;
  } else if (selectedModuleId != null && modulesPanelData) {
    const m = modulesPanelData.modules.find((x) => x.id === selectedModuleId);
    if (m) text = `Showing ${m.name} and its ${plural(m.members.length, "pathway")}.`;
  } else if (selectedPanelGene) {
    const n = graphPathwaysWithGene(selectedPanelGene).length;
    text = `Showing the ${plural(n, "pathway")} that ${n === 1 ? "contains" : "contain"} ${selectedPanelGene}.`;
  }
  nodeInfo.textContent = text;
  if (!selectedGraphPathway && !selectedPanelGene && selectedModuleId == null) return;
  nodeInfo.classList.add("is-active");
  const clear = document.createElement("button");
  clear.type = "button";
  clear.className = "text-btn";
  clear.textContent = "Clear selection";
  clear.addEventListener("click", clearNetworkNodeSelection);
  nodeInfo.appendChild(clear);
}

// Redrawing the graph drops the fading, so put the current selection back.
function restoreGraphSelection() {
  if (!selectedGraphPathway) return;
  const node = cy.getElementById(selectedGraphPathway);
  if (node.empty()) {
    selectedGraphPathway = null;
    return;
  }
  cy.elements().addClass("faded");
  node.closedNeighborhood().removeClass("faded");
}

// ---------- Pathways stay in the same place when the tissue changes ----------
let savedPositions = new Map();
let savedPositionsKey = "";

// Positions are reused only for the same pathways in the same layout.
function positionsKey() {
  return JSON.stringify([layoutSelect.value, lastQuery.groups.map((g) => g.pathways)]);
}

// Call before the old graph is destroyed.
function rememberPositions() {
  if (!isCyLive()) return;
  cy.nodes().forEach((n) => {
    if (!isClusterLabelNode(n)) savedPositions.set(n.id(), { ...n.position() });
  });
}

// Layout for a redraw: known pathways keep their place, new ones are placed around them.
function redrawLayoutOptions() {
  const options = networkLayoutOptions();
  const key = positionsKey();
  if (key !== savedPositionsKey) {
    savedPositions = new Map();
    savedPositionsKey = key;
  }
  if (layoutSelect.value === "modules") return options; // this layout depends on the clusters of each tissue
  const names = cy.nodes().map((n) => n.id());
  const known = names.filter((name) => savedPositions.has(name));
  if (!known.length) return options;
  if (known.length === names.length) {
    return { name: "preset", fit: false, animate: false, stop: options.stop, positions: (n) => savedPositions.get(n.id()) };
  }
  if (options.name !== "fcose") return options;
  return { ...options, fixedNodeConstraint: known.map((nodeId) => ({ nodeId, position: savedPositions.get(nodeId) })) };
}

// ---------- Group letters in the nodes ----------
const letterImages = new Map();

function nodeLetterImage(node) {
  const letter = node.data("groupLetter");
  if (!letter) return "none";
  const ink = groupInkColor(nodeColor(node));
  const key = `${letter}|${ink}`;
  if (!letterImages.has(key)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><text x="24" y="33" text-anchor="middle" font-family="Arial, sans-serif" font-size="26" font-weight="700" fill="${ink}">${escapeHtml(letter)}</text></svg>`;
    letterImages.set(key, `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`);
  }
  return letterImages.get(key);
}

// Name under a node, plus how many of the searched genes the pathway contains.
function nodeGraphLabel(name) {
  const hits = pathwayInterestHits(name).length;
  return hits ? `${nodeLabelText(name)}\n${plural(hits, "gene")}` : nodeLabelText(name);
}

// ---------- Gene search results ----------
function graphPathwaysWithGene(symbol) {
  const key = String(symbol).toUpperCase();
  return graphRosterEntries().filter(
    (row) => !row.hidden && pathwayGeneRecords(row.name).some((g) => geneRecordMatchKeys(g).includes(key))
  );
}

let interestEditing = false; // the list is open for editing while results exist

function renderInterestResults() {
  const done = interestApplied;
  const showResults = done && !interestEditing;
  el("interestGenesForm").hidden = showResults;
  el("interestGenesResults").hidden = !showResults;
  interestSearchButton.classList.toggle("is-active", done);
  interestSearchButton.textContent = "Search genes in network";
  if (!done || !cachedEdges) return;
  const rows = interestRecognized.map((gene) => ({ gene: gene.toUpperCase(), n: graphPathwaysWithGene(gene).length }));
  const found = rows.filter((row) => row.n);
  const absent = rows.filter((row) => !row.n).map((row) => row.gene);
  interestSearchButton.textContent = `Genes in network: ${found.length}`;
  el("interestGenesSummary").textContent =
    `${found.length} of ${plural(interestRecognized.length + interestUnrecognized.length, "gene")} found, in ${plural(graphPathwaysWithInterestHit(), "pathway")}`;
  el("interestGenesChips").innerHTML = found
    .map(
      (row) =>
        `<button type="button" class="gene-chip" data-gene="${escapeHtml(row.gene)}" aria-pressed="${row.gene === String(selectedPanelGene || "").toUpperCase()}">${escapeHtml(row.gene)} <span>${row.n}</span></button>`
    )
    .join("");
  el("interestGenesAbsent").textContent = absent.length ? `Not in these pathways: ${absent.join(", ")}` : "";
  el("interestGenesUnknown").textContent = interestUnrecognized.length
    ? `Not recognized, check spelling: ${interestUnrecognized.join(", ")}`
    : "";
}

function editInterestGenes() {
  interestEditing = true;
  renderInterestResults();
  interestGenesList.focus();
}

// ---------- Pathway list ----------
// Edges per pathway in one tissue, with the current cutoffs: the same number that tissue's own tab shows.
function tissueDegreeMap(tissueId) {
  const degree = new Map();
  const cache = tissueResults[tissueId];
  if (!cache || cache.status !== "ok") return degree;
  const overlapCutOff = readGeneSetCutoff(overlapSlider, 0);
  const jaccardCutOff = readGeneSetCutoff(jaccardSlider, 0);
  for (const e of cache.edges) {
    if (hiddenGraphNames.has(e.pathway_a) || hiddenGraphNames.has(e.pathway_b)) continue;
    if (!tissueCorrOk(tissueId, Math.abs(e.correlation)) || !passesGeneSetCutoffs(e, overlapCutOff, jaccardCutOff)) continue;
    degree.set(e.pathway_a, (degree.get(e.pathway_a) || 0) + 1);
    degree.set(e.pathway_b, (degree.get(e.pathway_b) || 0) + 1);
  }
  return degree;
}

function compareColumns() {
  if (!isAcrossScope() || !lastQuery) return [];
  return lastQuery.tissueIds.map((id) => ({
    label: id === "combined" ? "Combined" : formatTissueIdLabel(id),
    degree: tissueDegreeMap(id),
  }));
}

function groupBadgeHtml(letter, color) {
  const fill = cssColor(color, NEIGHBOR_COLOR);
  return `<span class="group-letter" aria-hidden="true" style="background:${fill};color:${groupInkColor(fill)}">${escapeHtml(letter || "")}</span>`;
}

// One heading per group, then added pathways, then neighbors. Rows keep their sort order inside each part.
function graphTableSections(rows) {
  const sections = lastQuery.groups
    .filter((g) => g.pathways.length)
    .map((g) => {
      const members = new Set(g.pathways);
      return { title: g.name || `Group ${g.letter}`, letter: g.letter, color: g.color, rows: rows.filter((r) => members.has(r.name)) };
    });
  sections.push({ title: "Added", letter: "", color: ADDED_COLOR, rows: rows.filter((r) => r.roleKind === "added") });
  sections.push({ title: "Neighbors", letter: "", color: NEIGHBOR_COLOR, rows: rows.filter((r) => r.roleKind === "neighbor") });
  return sections.filter((section) => section.rows.length);
}

// ---------- Downloads ----------
function downloadCsv(rows, kind) {
  const text = rows.map((row) => row.map(csvField).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  downloadHref(url, `pcxn_${kind}_${Date.now()}.csv`);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function exportClustersCsv() {
  const data = computeModulesPanelData();
  const modules = data.modules.filter((m) => m.members.length >= moduleMinSize);
  if (!modules.length) {
    showError("No clusters to export.");
    return;
  }
  downloadCsv(
    [
      ["cluster", "description", "pathways", "seeds", "sources", "pathway_names"],
      ...modules.map((m) => [
        m.name,
        m.desc,
        m.members.length,
        m.nSeeds,
        sourceMixText(m.sourceMix),
        m.members.map((name) => pathwayLabel(name)).join("; "),
      ]),
    ],
    "cluster_table"
  );
}

async function downloadSideTable() {
  if (graphSideTab === "clusters") {
    exportClustersCsv();
    return;
  }
  try {
    await ensureGeneMembership(); // the pathway file lists genes, which load on demand
  } catch (err) {
    showError(`Could not load gene membership. ${err.message}`);
    return;
  }
  exportPathwayInfoCsv();
}

// ---------- Add or remove tissues ----------
let tissueDraft = [];
let tissueUndo = null;

function setTissueEditOpen(open) {
  el("tissueEditPanel").hidden = !open;
  el("tissueEditButton").setAttribute("aria-expanded", String(open));
  if (!open) return;
  tissueDraft = lastQuery ? lastQuery.tissueIds.slice() : selectedTissueIds();
  el("tissueEditFilter").value = "";
  renderTissueEditList();
  updateTissueEditCount();
  el("tissueEditFilter").focus();
}

function renderTissueEditList() {
  // Tissues already in the network come first, so they can be removed without scrolling.
  const inNetwork = new Set(lastQuery ? lastQuery.tissueIds : []);
  const rows = filteredTissues(el("tissueEditFilter").value)
    .slice()
    .sort((a, b) => Number(inNetwork.has(b.tissue_id)) - Number(inNetwork.has(a.tissue_id)));
  el("tissueEditList").innerHTML = rows.length
    ? rows
        .map(
          (t) =>
            `<li><label><input type="checkbox" value="${escapeHtml(t.tissue_id)}"${tissueDraft.includes(t.tissue_id) ? " checked" : ""}> ${escapeHtml(tissueLabel(t.tissue_id))}</label></li>`
        )
        .join("")
    : "<li>No matching tissues</li>";
}

function updateTissueEditCount() {
  const topN = Math.max(0, parseInt(topNInput.value, 10) || 0);
  const files = (flattenQuerySet().length + topN) * tissueDraft.length;
  const over = !usesParquetApi() && files > MAX_TOTAL_FETCHES;
  let text = "Keep at least one tissue.";
  if (tissueDraft.length) {
    text = plural(tissueDraft.length, "tissue");
    if (!usesParquetApi()) text += `, ${files} of ${MAX_TOTAL_FETCHES} data files`;
    if (over) text += ". Choose fewer tissues.";
  }
  el("tissueEditCount").textContent = text;
  const current = lastQuery ? lastQuery.tissueIds : [];
  const same = tissueDraft.length === current.length && tissueDraft.every((id) => current.includes(id));
  el("tissueEditSave").disabled = over || same || tissueDraft.length === 0;
}

function hideTissueUndo() {
  tissueUndo = null;
  el("tissueUndo").hidden = true;
}

// Rebuild with these tissues, and stay on the same view (and the same tissue, if it is still there).
async function rebuildWithTissues(ids, activeId) {
  setTissueChecks(ids);
  await onTissueChange();
  pendingUrlTab = activeTab;
  pendingAcrossScope = activeId === ACROSS_SCOPE_ID;
  await onGo();
  if (activeId !== ACROSS_SCOPE_ID && activeId !== activeTissueId && lastQuery.tissueIds.includes(activeId)) {
    setActiveTissue(activeId);
  }
}

async function saveTissueEdit() {
  if (queryBusy) return;
  const before = lastQuery.tissueIds.slice();
  const activeBefore = activeTissueId;
  const removed = before.filter((id) => !tissueDraft.includes(id));
  const next = tissueDraft.slice();
  setTissueEditOpen(false);
  hideTissueUndo();
  await rebuildWithTissues(next, activeBefore);
  if (!removed.length || removed.some((id) => lastQuery.tissueIds.includes(id))) return; // nothing removed, or the build failed
  tissueUndo = { ids: before, activeId: activeBefore };
  el("tissueUndoText").textContent = `Removed ${removed.map((id) => tissueLabel(id)).join(" and ")}.`;
  el("tissueUndo").hidden = false;
}

async function undoTissueEdit() {
  if (queryBusy || !tissueUndo) return;
  const { ids, activeId } = tissueUndo;
  hideTissueUndo();
  await rebuildWithTissues(ids, activeId);
}

// ---------- Events ----------
function attachResultsLayoutEvents() {
  el("cutoffReset").addEventListener("click", resetCutoffs);
  el("graphicOptionsButton").addEventListener("click", () => setGraphicOptionsOpen(el("graphicOptionsPanel").hidden));
  el("graphicOptionsClose").addEventListener("click", () => setGraphicOptionsOpen(false));
  el("downloadSideTable").addEventListener("click", downloadSideTable);
  el("interestGenesEdit").addEventListener("click", editInterestGenes);
  el("interestGenesClearResults").addEventListener("click", onClearInterest);
  el("interestGenesChips").addEventListener("click", (evt) => {
    const chip = evt.target.closest("[data-gene]");
    if (chip) selectPanelGene(chip.dataset.gene);
  });

  el("tissueEditButton").addEventListener("click", () => setTissueEditOpen(el("tissueEditPanel").hidden));
  el("tissueEditCancel").addEventListener("click", () => setTissueEditOpen(false));
  el("tissueEditSave").addEventListener("click", saveTissueEdit);
  el("tissueUndoButton").addEventListener("click", undoTissueEdit);
  el("tissueEditFilter").addEventListener("input", renderTissueEditList);
  el("tissueEditList").addEventListener("change", (evt) => {
    const id = evt.target.value;
    tissueDraft = evt.target.checked ? [...tissueDraft, id] : tissueDraft.filter((x) => x !== id);
    updateTissueEditCount();
  });
  el("tissueEdit").addEventListener("keydown", (evt) => {
    if (evt.key !== "Escape") return;
    setTissueEditOpen(false);
    el("tissueEditButton").focus();
  });
  document.addEventListener("click", (evt) => {
    if (!el("tissueEditPanel").hidden && !el("tissueEdit").contains(evt.target)) setTissueEditOpen(false);
  });
  // A new query from the Network parameters panel makes the old Undo meaningless.
  queryForm.addEventListener("submit", hideTissueUndo);
}
