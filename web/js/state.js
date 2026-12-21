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
let fullNodeNames = false;
let nodeLabelSize = "medium";
let nodeLabelFont = "sans";
let dataTable = null;
let cxChart = null;
let hiddenGraphNames = new Set();
let graphNodeEdgesSort = null; // null | "desc" | "asc"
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
const ACROSS_K_DEFAULT = 5;
const ACROSS_K_MIN = 1;
const ACROSS_K_MAX = 15;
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
let acrossK = ACROSS_K_DEFAULT;
let acrossRowMode = ACROSS_ROW_UNIQUE;
let acrossEdgeMode = ACROSS_EDGE_ALL;
let acrossMatrix = null;
let acrossHitCells = [];
let acrossHoverBound = false;

// Node colors for group 1, 2, 3, ... (cycles if you add more groups than
// this has entries). Deliberately avoids the neighbor blue (#2563eb, see
// nodeColor()) so seeds and neighbors never look like the same category.
// Group 1 defaults to the same near-black the app previously used
// unconditionally for "the query pathway", so the common single-group case
// looks exactly as it did before groups existed.
const GROUP_COLORS = ["#111827", "#dc2626", "#059669", "#7c3aed", "#d97706", "#0e7490", "#db2777", "#65a30d"];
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

function makeGroup() {
  groupIdCounter += 1;
  const color = GROUP_COLORS[(groupIdCounter - 1) % GROUP_COLORS.length];
  const group = { id: `g${groupIdCounter}`, name: `Group ${groupIdCounter}`, color, pathways: [], rowEl: null, combobox: null, chipsExpanded: false };
  groups.push(group);
  return group;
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

function updateFetchCounter() {
  const plan = plannedFetchCount();
  const over = fetchWouldExceedCap();
  const maxTissuesOneSeed = Math.max(1, Math.floor(MAX_TOTAL_FETCHES / Math.max(1, 1 + plan.topN)));
  if (usesParquetApi()) {
    if (plan.seedCount === 0) {
      fetchCounterEl.textContent = `Backend parquet-api · ${plan.tissueCount} tissue(s). Add pathways to estimate API calls.`;
      fetchCounterEl.classList.remove("warn");
    } else {
      const apiCalls = plan.tissueCount * (plan.topN > 0 ? 2 : 1);
      const modeNote = plan.topN > 0 ? "neighbors + induced" : "induced (Top N = 0)";
      fetchCounterEl.textContent = `Backend parquet-api · ~${apiCalls} batch call(s), ${modeNote} · ${plan.seedCount} seed(s), ${plan.tissueCount} tissue(s). Switch with ?backend=json.`;
      fetchCounterEl.classList.remove("warn");
    }
  } else if (plan.seedCount === 0) {
    if (plan.tissueCount > maxTissuesOneSeed) {
      fetchCounterEl.textContent = `At Top N ${plan.topN}, at most ${maxTissuesOneSeed} tissue(s) fit the ${MAX_TOTAL_FETCHES}-file limit with one pathway. ${plan.tissueCount} selected.`;
      fetchCounterEl.classList.add("warn");
    } else {
      fetchCounterEl.textContent = "";
      fetchCounterEl.classList.remove("warn");
    }
  } else if (over) {
    fetchCounterEl.textContent = `${plan.seedCount} pathway(s) × ${plan.tissueCount} tissue(s) would fetch ${plan.total} files, above the ${MAX_TOTAL_FETCHES}-file limit. Reduce tissues, pathways, or Top N.`;
    fetchCounterEl.classList.add("warn");
  } else {
    fetchCounterEl.textContent = `Backend json · ${plan.seedCount} pathway(s) across ${groups.length} group(s) → ${plan.perTissue} file(s) × ${plan.tissueCount} tissue(s) = ${plan.total} (limit ${MAX_TOTAL_FETCHES}). ?backend=parquet-api to compare.`;
    fetchCounterEl.classList.remove("warn");
  }
  if (!queryBusy) goButton.disabled = over;
  updateSeedsSummary();
  renderGroupTabs();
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

function updateSeedsSummary() {
  if (!seedsSummary) return;
  const n = flattenQuerySet().length;
  const g = groups.length;
  const open = seedsPanel && !seedsPanel.hidden;
  const action = open ? "Hide list" : "Click to view";
  if (n === 0) seedsSummary.textContent = action;
  else if (g <= 1) seedsSummary.textContent = `${action} · ${n}`;
  else seedsSummary.textContent = `${action} · ${g} groups (${n})`;
}

function setActiveGroup(id) {
  closeAllGroupMenus();
  const group = groups.find((g) => g.id === id) || groups[0] || null;
  activeGroupId = group ? group.id : null;
  renderGroupTabs();
}

function renderGroupTabs() {
  if (!groupTabList) return;
  groupTabList.innerHTML = "";
  const multi = groups.length > 1;
  groupTabList.hidden = !multi;
  if (!groups.some((g) => g.id === activeGroupId)) {
    activeGroupId = groups[0] ? groups[0].id : null;
  }
  if (multi) {
    for (const g of groups) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tab group-tab";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", g.id === activeGroupId ? "true" : "false");
      const swatch = document.createElement("span");
      swatch.className = "group-swatch";
      swatch.style.background = cssColor(g.color);
      btn.appendChild(swatch);
      const label = document.createElement("span");
      label.className = "group-tab-label";
      label.textContent = `${g.name} (${g.pathways.length})`;
      btn.appendChild(label);
      const remove = document.createElement("span");
      remove.className = "group-tab-remove";
      remove.setAttribute("role", "button");
      remove.setAttribute("aria-label", `Remove group ${g.name}`);
      remove.tabIndex = 0;
      remove.title = `Remove ${g.name}`;
      remove.textContent = "×";
      const onRemove = (evt) => {
        evt.preventDefault();
        evt.stopPropagation();
        removeGroup(g.id);
      };
      remove.addEventListener("click", onRemove);
      remove.addEventListener("keydown", (evt) => {
        if (evt.key === "Enter" || evt.key === " ") onRemove(evt);
      });
      btn.appendChild(remove);
      btn.addEventListener("click", (evt) => {
        if (evt.target.closest(".group-tab-remove")) return;
        setActiveGroup(g.id);
      });
      groupTabList.appendChild(btn);
    }
  }
  for (const g of groups) {
    if (g.rowEl) g.rowEl.hidden = multi && g.id !== activeGroupId;
  }
}

function removeGroup(id) {
  if (groups.length <= 1) return;
  const idx = groups.findIndex((g) => g.id === id);
  if (idx === -1) return;
  const [group] = groups.splice(idx, 1);
  group.rowEl.remove();
  if (activeGroupId === id) activeGroupId = groups[0] ? groups[0].id : null;
  updateRemoveButtonsVisibility();
  renderGroupTabs();
  updateSeedsSummary();
  updateFetchCounter();
  writeUrlState();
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
  row.className = "group-row";
  row.dataset.groupId = group.id;
  row.innerHTML = `
    <div class="group-row-header">
      <span class="group-swatch" style="background:${cssColor(group.color)}"></span>
      <input type="text" class="group-name-input" value="${escapeHtml(group.name)}" aria-label="Group name">
    </div>
    <div class="chip-list"></div>
    <div class="combobox">
      <input type="text" class="group-pathway-input" placeholder="Add a pathway…" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-controls="menu-${group.id}" aria-expanded="false">
      <ul id="menu-${group.id}" class="combobox-menu" role="listbox" hidden></ul>
    </div>
    <div class="group-lookup">
      <p class="group-lookup-line">
        Bulk lookup:
        <button type="button" class="bulk-lookup-btn text-btn">By Pathway Keywords</button>.
        <button type="button" class="from-genes-btn text-btn">By Genes</button>
      </p>
    </div>
  `;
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
