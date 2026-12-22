"use strict";
/* App state, query groups, tissue selection, fetch-cap counter, seed chips. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

// ---------- App state ----------
let tissuesIndexData = null;
let currentTissueId = null;
let pathwayIndexData = null; // full pathway_index.json for the current tissue
// Edge records inside a slice file identify the OTHER pathway by its raw
// pathway_name (that's all the ETL stores per-edge - see
// pipeline/prepare_pcxn_dataset.py's write_json_slice), not by pathway_id.
// Slice filenames, however, are the slugified pathway_id (colons etc.
// replaced - see slugify() in that same script). So fetching a neighbor's
// (or a query member's) own slice requires translating name -> id first;
// this map (keyed by the display-facing pathway_name) does that and doubles
// as the lookup for per-node metadata (collection/source_db) on click.
let pathwayByName = new Map(); // pathway_name -> index entry
/** Human-readable label from pathway_index (falls back to systematic pathway_name). */
function pathwayLabel(pOrName) {
  if (!pOrName) return "";
  let entry = null;
  if (typeof pOrName === "string") {
    entry = pathwayByName.get(pOrName) || null;
    if (!entry) return pOrName;
  } else {
    entry = pOrName;
  }
  if (entry.is_ambiguous && entry.display_name_with_source) return entry.display_name_with_source;
  if (entry.display_name) return entry.display_name;
  return entry.pathway_name || "";
}
function pathwaySearchText(p) {
  return [p.pathway_name, p.display_name, p.display_name_with_source]
    .filter(Boolean)
    .join("\n")
    .toLowerCase();
}
let pColumn = null; // e.g. "neg_log10_p_value" or "p_value"
let fdrColumn = null;
let pvalueMode = "raw";

let lastQuery = null; // {groupByName, groups: [{id,name,color,pathways:[name,...]}], corrCutOff, fdrCutOff}
let cachedEdges = null; // unfiltered induced-subgraph edges for the active tissue
let cachedMaxAbsCorr = 0;
let cachedMaxJaccard = 0;
let corrManuallyAdjusted = false;
let tissueResults = {}; // tissue_id -> {status, edges, neighborNames, failedQueryNames, failedNames, maxAbsCorr, errorMessage}
let activeTissueId = null;
let selectedTissues = []; // tissue_id[] in tissues_index order
let tissueMenuItems = [];
let tissueMenuIndex = -1;

let cy = null;
let showClusterLabels = false;
let edgeContrastScale = false; // relative color/width scaling for the current view
let clusterWeightMode = "correlation"; // correlation | jaccard | overlap
let lastPathwayClustering = null; // shared hierarchical result for network + heatmap
// Cluster assignment method: "dendrogram" = heuristic cut of the average-linkage tree (original behaviour);
// "leiden" = stable modules from consensus Leiden (modules.js). Heatmap order always comes from the dendrogram.
let clusterMethod = "dendrogram";
// Leiden needs non-negative weights. In correlation mode: "positive-only" clusters on r > 0 edges (negative edges
// stay as links between modules); "absolute" uses |r| (puts anti-correlated pathways in one module).
const CLUSTER_SIGN_POLICY = "positive-only";
const CONSENSUS_RUNS = 100;
const CONSENSUS_SHARE = 0.9; // two pathways join a module when together in >= 90% of runs
const MODULE_MIN_SIZE = 2;
const moduleClusteringCache = new Map(); // edge-set key -> consensusModules() result (small LRU)
let deferModuleClustering = false; // true while a slider/cutoff drag is being handled
let moduleReclusterTimer = null;
let fullNodeNames = true;
let nodeLabelSize = "medium";
let nodeLabelFont = "sans";
let dataTable = null;
let cxChart = null;
let hiddenGraphNames = new Set();
let graphNodeEdgesSort = "desc"; // "desc" | "asc"
let graphAddItems = [];
let graphAddIndex = -1;

const ROUTING_PARAMS = ["data", "dataBase", "base", "backend", "background"];
const MAX_TOTAL_FETCHES = 300;
const PARQUET_SLICE_TOP_N = 200; // approximate full-slice ranking via API top_n
let lastQueryTiming = null; // { backend, tissueCount, requests, totalMs, perTissue: [...] }

// Multi-background catalog (expression matrix). Legacy flat HF trees have no
// catalogs_index.json — Explore synthesizes a single background and unprefixed paths.
let catalogsIndexData = null;
let labelsData = null; // { backgrounds: {}, tissues: {} }
let activeBackgroundId = "";
let legacyFlatLayout = false;
const CHIP_PREVIEW = 8;
const ACROSS_ROW_UNIQUE = "unique";
const ACROSS_ROW_REPEAT = "repeat";
const ACROSS_EDGE_ALL = "all";
const ACROSS_EDGE_FLIP = "flip";
const ACROSS_EDGE_SAME = "same";
const ACROSS_SCOPE_ID = "across";
const ACROSS_NS_FILL = "#d9d9d9";
const ACROSS_POS = [178, 24, 43];
const ACROSS_NEG = [33, 102, 172];
const ACROSS_ZERO = [247, 247, 247];
const SIGN_FLIP_COLOR = "#7c3aed";
let activeTab = "network";
let pendingUrlTab = null;
let pendingAcrossScope = false;
let acrossRowMode = ACROSS_ROW_UNIQUE;
let acrossEdgeMode = ACROSS_EDGE_ALL;
let acrossHeatSignMode = ACROSS_EDGE_ALL;
let acrossMatrix = null;
let acrossHitCells = [];
let acrossHoverBound = false;

// Node colors for groups A, B, C, ... (cycles past eight). Group A keeps the
// near-black the app always used for "the query pathway". Red and purple are
// left out (red = positive-correlation edges, purple = sign flips), and so is
// the neighbor blue (#2563eb, see nodeColor()).
const GROUP_COLORS = ["#111827", "#e08a00", "#059669", "#f3a6c8", "#a3e635", "#0e7490", "#facc15", "#9ca3af"];
const NEIGHBOR_COLOR = "#2563eb";
const ADDED_COLOR = "#5b4a3a";
const SAFE_CSS_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function cssColor(value, fallback = "#111827") {
  return typeof value === "string" && SAFE_CSS_COLOR.test(value.trim()) ? value.trim() : fallback;
}

// ---------- Groups state ----------
// Each group: {id, name, color, pathways: [pathway_index entry, ...], rowEl,
// combobox: {inputEl, menuEl, containerEl, items, index}, chipsExpanded}
let groups = [];
let groupIdCounter = 0;
let activeGroupId = null;
let bulkLookupGroup = null;
let bulkLookupItems = [];
let fromGenesGroup = null;
let fromGenesItems = [];
let fromGenesPrefillKey = null;
let lastFromGenesHits = [];
let fromGenesSortKey = "q";
let fromGenesSortDir = "asc";
let startMode = "pathways";
const landingPathwayCb = landingPathwayInput && landingPathwayMenu
  ? { inputEl: landingPathwayInput, menuEl: landingPathwayMenu, containerEl: landingPathwayCombobox, items: [], index: -1 }
  : null;
let landingKeywordItems = [];
let landingGeneItems = [];
let lastLandingGeneHits = [];
let landingGeneChecked = new Set();
let landingGeneSortKey = "q";
let landingGeneSortDir = "asc";
let landingScoreItems = [];
let lastLandingScoreHits = [];
let landingScoreChecked = new Set();
let landingScoreSortKey = "q";
let landingScoreSortDir = "asc";
let pathwayScoreByName = new Map();
let scoreOverlayActive = false;
let scoreOverlayMeta = null;
let geneMembership = null;
let geneMembershipError = null;
let interestApplied = false;
let interestMatchKeys = new Set();
let interestRecognized = [];
let interestUnrecognized = [];
let interestTokenCount = 0;
const INTEREST_RING = "#b45309";
const SCORE_AUC_LO = 0.25;
const SCORE_AUC_HI = 0.75;
const SCORE_AUC_DEAD_LO = 0.45;
const SCORE_AUC_DEAD_HI = 0.55;
const SCORE_Z_DEAD = 1.5;
const SCORE_UNSCORED_COLOR = "#c5cdd6";
// Node fill: "group" = query groups / neighbours (original), "module" = cluster or module colour (Colour by toggle).
let colorBy = "group";
let graphSideTab = "pathways"; // right-hand panel tab: pathways | clusters
// Module colours, copied from Genedex (NET_COLOURS): twenty categorical colours in a fixed order, none grey,
// neighbouring colours checked for colour-blind separation. Past 20 they repeat, so modules keep their M/C labels.
const MODULE_COLORS = [
  "#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647", "#853a5c", "#85b3f7",
  "#b740b1", "#99741b", "#115c91", "#be76ff", "#7fca23", "#831d9e", "#b5360e", "#a5a34c", "#49620e", "#ae5d78",
];
const MODULE_UNASSIGNED_COLOR = "#c5cdd6";
const SCORE_DOWN_COLOR = "#2166ac";
const SCORE_MID_COLOR = "#f7f7f7";
const SCORE_UP_COLOR = "#b2182b";

// Each group takes the first free slot: slot 0 = A, 1 = B, ... and its color
// goes with the slot, so removing and re-adding a group gives back the same
// letter and color instead of moving on to the next one.
function groupLetterForSlot(slot) {
  return slot < 26 ? String.fromCharCode(65 + slot) : String(slot + 1);
}

function makeGroup() {
  groupIdCounter += 1;
  const used = new Set(groups.map((g) => g.slot));
  let slot = 0;
  while (used.has(slot)) slot += 1;
  const letter = groupLetterForSlot(slot);
  const color = GROUP_COLORS[slot % GROUP_COLORS.length];
  const group = { id: `g${groupIdCounter}`, slot, letter, name: `Group ${letter}`, color, pathways: [], rowEl: null, combobox: null, chipsExpanded: false };
  groups.push(group);
  return group;
}

// Letter color on a group badge: white on dark fills, near-black on light ones.
function groupInkColor(color) {
  const hex = cssColor(color).slice(1);
  const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.18 ? "#111827" : "#ffffff";
}

function groupBadge(group) {
  const badge = document.createElement("span");
  badge.className = "np-badge";
  badge.setAttribute("aria-hidden", "true");
  badge.style.background = cssColor(group.color);
  badge.style.color = groupInkColor(group.color);
  badge.textContent = group.letter;
  return badge;
}

function countLabel(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function clearAllGroupRows() {
  for (const g of groups) {
    if (g.rowEl) g.rowEl.remove();
  }
  groups = [];
  groupIdCounter = 0;
  activeGroupId = null;
}

function resetGroups() {
  clearAllGroupRows();
  addGroupRow(makeGroup());
  updateFetchCounter();
}

function loadGroupsFromPayload(payload) {
  clearAllGroupRows();
  for (const gp of payload) {
    const group = makeGroup();
    if (gp && typeof gp.name === "string" && gp.name.trim()) group.name = gp.name.trim();
    if (gp && typeof gp.color === "string" && SAFE_CSS_COLOR.test(gp.color.trim())) group.color = gp.color.trim();
    addGroupRow(group);
    if (gp && Array.isArray(gp.pathways)) {
      for (const name of gp.pathways) {
        const entry = pathwayByName.get(name);
        if (entry && !allChippedNames().has(name)) group.pathways.push(entry);
      }
    }
    renderChips(group);
  }
  if (groups.length === 0) {
    resetGroups();
  } else {
    updateRemoveButtonsVisibility();
    updateFetchCounter();
  }
}

function allChippedNames() {
  const names = new Set();
  for (const g of groups) {
    for (const p of g.pathways) names.add(p.pathway_name);
  }
  return names;
}

function flattenQuerySet() {
  const seen = new Set();
  const result = [];
  for (const g of groups) {
    for (const p of g.pathways) {
      if (!seen.has(p.pathway_name)) {
        seen.add(p.pathway_name);
        result.push({ id: p.pathway_id, name: p.pathway_name });
      }
    }
  }
  return result;
}

function updateRemoveButtonsVisibility() {
  // Remove controls live on the grey group tabs; refreshed by renderGroupTabs().
}

function selectedTissueIds() {
  return selectedTissues.slice();
}

function defaultTissueIds() {
  const ids = (tissuesIndexData && tissuesIndexData.tissues ? tissuesIndexData.tissues : []).map((t) => t.tissue_id);
  if (ids.includes("combined")) return ["combined"];
  return ids.slice(0, 1);
}

function referenceTissueId(ids = selectedTissueIds()) {
  if (ids.includes("combined")) return "combined";
  return ids[0] || null;
}

function orderedTissueIds(ids) {
  const order = (tissuesIndexData && tissuesIndexData.tissues ? tissuesIndexData.tissues : []).map((t) => t.tissue_id);
  const wanted = new Set(ids);
  return order.filter((id) => wanted.has(id));
}

function tissueSummaryText(ids = selectedTissueIds()) {
  if (ids.length === 0) return "Select tissues";
  if (ids.length <= 2) return ids.map((id) => tissueLabel(id)).join(", ");
  return `${ids.length} tissues`;
}

function updateTissueSummary() {
  const ids = selectedTissueIds();
  tissueSummary.textContent = tissueSummaryText(ids);
  tissueSummary.title =
    ids.length === 0
      ? "Select tissues"
      : ids.map((id) => {
          const nice = tissueLabel(id);
          return nice === id ? id : `${nice} (${id})`;
        }).join(", ");
}

function setTissueChecks(ids) {
  selectedTissues = orderedTissueIds(ids);
  updateTissueSummary();
  syncTissueMenuCheckboxes();
  renderTissueChips();
}

function renderTissueChips() {
  if (!tissueChipList) return;
  tissueChipList.innerHTML = "";
  for (const id of selectedTissues) {
    const chip = document.createElement("span");
    chip.className = "chip";
    const label = document.createElement("span");
    label.className = "chip-label";
    label.textContent = tissueLabel(id);
    label.title = id;
    chip.appendChild(label);
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "chip-remove";
    removeBtn.setAttribute("aria-label", `Remove ${tissueLabel(id)}`);
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => {
      removeTissueChip(id);
    });
    chip.appendChild(removeBtn);
    tissueChipList.appendChild(chip);
  }
}

async function removeTissueChip(tissueId) {
  if (selectedTissues.length <= 1) {
    setTissueChecks(defaultTissueIds());
    await onTissueChange();
    return;
  }
  await toggleTissue(tissueId);
}

function parseUrlTissues() {
  const params = new URLSearchParams(window.location.search);
  const valid = new Set((tissuesIndexData.tissues || []).map((t) => t.tissue_id));
  const fromList = (params.get("tissues") || "")
    .split(",")
    .map((s) => s.trim())
    .filter((id) => valid.has(id));
  if (fromList.length) return fromList;
  const one = params.get("tissue");
  if (one && valid.has(one)) return [one];
  return defaultTissueIds();
}

function plannedFetchCount() {
  const seedCount = flattenQuerySet().length;
  const topN = Math.max(0, parseInt(topNInput.value, 10) || 0);
  const tissueCount = Math.max(1, selectedTissueIds().length);
  return {
    seedCount,
    topN,
    tissueCount,
    perTissue: seedCount + topN,
    total: (seedCount + topN) * tissueCount,
  };
}

function usesParquetApi() {
  return ACTIVE_DATA_BACKEND === "parquet-api";
}

function fetchWouldExceedCap() {
  if (usesParquetApi()) return false;
  const plan = plannedFetchCount();
  return plan.seedCount > 0 && plan.total > MAX_TOTAL_FETCHES;
}

// Plain-language summary beside Build network (#querySummary), the query
// size / limit line under it (#fetchCounter) and the Top N hint.
function updateFetchCounter() {
  const plan = plannedFetchCount();
  const over = fetchWouldExceedCap();
  const tissueCount = selectedTissueIds().length;
  let summary;
  let detail = "";
  if (plan.seedCount === 0) {
    summary = "Add at least one pathway to build a network";
  } else if (tissueCount === 0) {
    summary = "Select at least one tissue";
  } else if (over) {
    summary = "This query is too large to build";
    detail = `It needs ${plan.total} data files and the limit is ${MAX_TOTAL_FETCHES}. Use fewer tissues, fewer pathways or a lower Top N.`;
  } else {
    summary = `${countLabel(plan.seedCount, "pathway")} in ${countLabel(groups.length, "group")}, ${countLabel(tissueCount, "tissue")}`;
    if (!usesParquetApi()) detail = `Query size: ${plan.total} of ${MAX_TOTAL_FETCHES} data files.`;
  }
  if (querySummary) {
    querySummary.textContent = summary;
    querySummary.classList.toggle("warn", over);
  }
  fetchCounterEl.textContent = detail;
  fetchCounterEl.classList.toggle("warn", over);
  if (topNHint) {
    topNHint.textContent = plan.topN === 0 ? "0 shows only your pathways" : `Adds ${countLabel(plan.topN, "neighbor")}`;
  }
  if (!queryBusy) goButton.disabled = over;
  updateSeedsSummary();
  renderGroupTabs();
  if (typeof updateStaleResultsCue === "function") updateStaleResultsCue();
}

function closeSeedsPanel() {
  if (!seedsPanel) return;
  seedsPanel.hidden = true;
  if (seedsSummary) seedsSummary.setAttribute("aria-expanded", "false");
  updateSeedsSummary();
}

function openSeedsPanel() {
  if (!seedsPanel) return;
  seedsPanel.hidden = false;
  if (seedsSummary) seedsSummary.setAttribute("aria-expanded", "true");
  renderGroupTabs();
  updateSeedsSummary();
}

function toggleSeedsPanel() {
  if (!seedsPanel) return;
  if (seedsPanel.hidden) openSeedsPanel();
  else closeSeedsPanel();
}

// "Hide pathways" / "Edit pathways" link, plus the folded one-line view
// (#groupSummary) that shows while the group cards are hidden.
function updateSeedsSummary() {
  if (!seedsSummary) return;
  const open = seedsPanel && !seedsPanel.hidden;
  seedsSummary.textContent = open ? "Hide pathways" : "Edit pathways";
  if (!groupSummary) return;
  groupSummary.hidden = open;
  groupSummary.innerHTML = "";
  if (open) return;
  for (const g of groups) {
    const item = document.createElement("span");
    item.className = "np-group-summary-item";
    item.appendChild(groupBadge(g));
    const text = document.createElement("span");
    const name = document.createElement("strong");
    name.textContent = g.name;
    const count = document.createElement("span");
    count.className = "np-count";
    count.textContent = countLabel(g.pathways.length, "pathway");
    text.append(name, " ", count);
    item.appendChild(text);
    groupSummary.appendChild(item);
  }
}

function setActiveGroup(id) {
  closeAllGroupMenus();
  const group = groups.find((g) => g.id === id) || groups[0] || null;
  activeGroupId = group ? group.id : null;
  renderGroupTabs();
  updateLandingTargetHint();
  if (landing && !landing.hidden && landingPathwayCb && !landingPathwayCb.menuEl.hidden) {
    openLandingPathwayMenu();
  }
}

// One or two groups: every card shows. Three or more: #groupTabList lists the
// groups and only the active card stays visible.
function renderGroupTabs() {
  if (!groupTabList) return;
  const focusedId =
    document.activeElement && groupTabList.contains(document.activeElement)
      ? document.activeElement.dataset.groupId
      : null;
  groupTabList.innerHTML = "";
  const many = groups.length > 2;
  groupTabList.hidden = !many;
  if (!groups.some((g) => g.id === activeGroupId)) {
    activeGroupId = groups[0] ? groups[0].id : null;
  }
  if (many) {
    for (const g of groups) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "np-group-pick";
      btn.dataset.groupId = g.id;
      btn.setAttribute("aria-pressed", g.id === activeGroupId ? "true" : "false");
      btn.appendChild(groupBadge(g));
      const label = document.createElement("span");
      label.className = "np-group-pick-name";
      label.textContent = g.name;
      btn.appendChild(label);
      const count = document.createElement("span");
      count.className = "np-count";
      count.textContent = countLabel(g.pathways.length, "pathway");
      btn.appendChild(count);
      btn.addEventListener("click", () => setActiveGroup(g.id));
      groupTabList.appendChild(btn);
    }
    if (focusedId) {
      const again = groupTabList.querySelector(`[data-group-id="${CSS.escape(focusedId)}"]`);
      if (again) again.focus();
    }
  }
  for (const g of groups) {
    if (!g.rowEl) continue;
    g.rowEl.hidden = many && g.id !== activeGroupId;
    const count = g.rowEl.querySelector(".np-card-count");
    if (count) count.textContent = countLabel(g.pathways.length, "pathway");
    const remove = g.rowEl.querySelector(".group-remove-btn");
    if (remove) {
      remove.hidden = groups.length <= 1;
      remove.setAttribute("aria-label", `Remove group ${g.name}`);
    }
  }
}

function removeGroup(id) {
  if (groups.length <= 1) return;
  const idx = groups.findIndex((g) => g.id === id);
  if (idx === -1) return;
  const [group] = groups.splice(idx, 1);
  const hadFocus = group.rowEl.contains(document.activeElement);
  group.rowEl.remove();
  if (activeGroupId === id) activeGroupId = groups[0] ? groups[0].id : null;
  updateRemoveButtonsVisibility();
  renderGroupTabs();
  updateSeedsSummary();
  updateFetchCounter();
  writeUrlState();
  if (hadFocus) {
    const next = groups.find((g) => g.id === activeGroupId);
    const input = next && next.rowEl ? next.rowEl.querySelector(".group-name-input") : null;
    if (input) input.focus();
  }
}

function renderChips(group) {
  const chipList = group.rowEl.querySelector(".chip-list");
  chipList.innerHTML = "";
  const total = group.pathways.length;
  const expanded = !!group.chipsExpanded;
  const visible = expanded || total <= CHIP_PREVIEW ? group.pathways : group.pathways.slice(0, CHIP_PREVIEW);
  for (const p of visible) {
    const chip = document.createElement("span");
    chip.className = "chip";
    const label = document.createElement("span");
    label.className = "chip-label";
    label.textContent = pathwayLabel(p);
    label.title = p.pathway_name;
    chip.appendChild(label);
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "chip-remove";
    removeBtn.setAttribute("aria-label", `Remove ${pathwayLabel(p)}`);
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => {
      group.pathways = group.pathways.filter((x) => x.pathway_name !== p.pathway_name);
      renderChips(group);
      syncMenuCheckbox(group, p.pathway_name, false);
      syncBulkCheckbox(p.pathway_name, false);
      syncFromGenesCheckbox(p.pathway_name, false);
      syncLandingPathwayCheckbox(p.pathway_name, false);
      updateFetchCounter();
    });
    chip.appendChild(removeBtn);
    chipList.appendChild(chip);
  }
  if (total > CHIP_PREVIEW) {
    const more = document.createElement("button");
    more.type = "button";
    more.className = "text-btn chip-more";
    more.textContent = expanded ? "Show less" : `+${total - CHIP_PREVIEW} more`;
    more.addEventListener("click", () => {
      group.chipsExpanded = !group.chipsExpanded;
      renderChips(group);
    });
    chipList.appendChild(more);
  }
  updateFetchCounter();
  updateLandingState();
}

function addGroupRow(group) {
  const row = document.createElement("div");
  row.className = "group-row np-card";
  row.dataset.groupId = group.id;
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", `Group ${group.letter}`);
  row.innerHTML = `
    <div class="group-row-header np-card-head">
      <input type="text" class="group-name-input" value="${escapeHtml(group.name)}" aria-label="Name of group ${escapeHtml(group.letter)}">
      <span class="np-count np-card-count"></span>
      <button type="button" class="np-link group-remove-btn">Remove</button>
    </div>
    <div class="chip-list"></div>
    <div class="np-card-add">
      <div class="combobox">
        <input type="text" class="group-pathway-input" placeholder="Add a pathway by name" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-controls="menu-${group.id}" aria-expanded="false" aria-label="Add a pathway to group ${escapeHtml(group.letter)}">
        <ul id="menu-${group.id}" class="combobox-menu" role="listbox" hidden></ul>
      </div>
      <p class="group-lookup-line">
        <span class="np-muted">Bulk lookup:</span>
        <button type="button" class="bulk-lookup-btn np-link">By pathway keywords</button>
        <button type="button" class="from-genes-btn np-link">By genes</button>
      </p>
    </div>
  `;
  row.querySelector(".np-card-head").prepend(groupBadge(group));
  row.querySelector(".group-remove-btn").addEventListener("click", () => removeGroup(group.id));
  row.addEventListener("click", () => {
    if (activeGroupId !== group.id) setActiveGroup(group.id);
  });
  groupsContainer.appendChild(row);
  group.rowEl = row;

  const nameInput = row.querySelector(".group-name-input");
  nameInput.addEventListener("input", () => {
    group.name = nameInput.value;
    renderGroupTabs();
    updateSeedsSummary();
    if (bulkLookupDialog.open && bulkLookupGroup === group) {
      bulkLookupTitle.textContent = `By Pathway Keywords — ${group.name}`;
    }
    if (fromGenesDialog.open && fromGenesGroup === group) {
      fromGenesTitle.textContent = `By Genes — ${group.name}`;
    }
  });

  const inputEl = row.querySelector(".group-pathway-input");
  const menuEl = row.querySelector(".combobox-menu");
  const containerEl = row.querySelector(".combobox");
  group.combobox = { inputEl, menuEl, containerEl, items: [], index: -1 };
  attachGroupComboboxEvents(group);

  row.querySelector(".bulk-lookup-btn").addEventListener("click", () => openBulkLookup(group));
  row.querySelector(".from-genes-btn").addEventListener("click", () => openFromGenes(group));

  renderChips(group);
  activeGroupId = group.id;
  updateRemoveButtonsVisibility();
  renderGroupTabs();
}
