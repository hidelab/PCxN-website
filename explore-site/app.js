"use strict";
/* PCxN Explore - static edition.
 * Reads config.js's DATA_BASE_URL, then replicates the old app's two-stage
 * "getCorrelation.jsp" query as static-file fetches (see the design doc /
 * scripts/prepare_pcxn_dataset.py for the data shape this consumes).
 *
 * Multi-pathway, multi-group Explore (see the design doc's later addition):
 * you can select pathways into one or more named "groups" (like the legacy
 * app's up/down-regulated seed lists, generalized to N groups). The query
 * algorithm treats the union of every group's pathways as one combined seed
 * set - group identity only ever affects rendering (node color), never the
 * query itself, exactly like the legacy app's up/down split never affected
 * its SQL query, only its frontend coloring.
 */

// ---------- DOM ----------
const el = (id) => document.getElementById(id);
const errorBanner = el("error-banner");
const errorBannerText = el("error-banner-text");
const tissueList = el("tissueList");
const tissueCombobox = el("tissueCombobox");
const tissueSummary = el("tissueSummary");
const tissueMenu = el("tissueMenu");
const tissueFilter = el("tissueFilter");
const tissueChipList = el("tissueChipList");
const tissueTabList = el("tissueTabList");
const collectionSelect = el("collectionSelect");
const groupsContainer = el("groupsContainer");
const addGroupButton = el("addGroupButton");
const fetchCounterEl = el("fetchCounter");
const topNInput = el("topNInput");
const corrCutoffInput = el("corrCutoffInput");
const pCutoffInput = el("pCutoffInput");
const queryForm = el("query-form");
const seedsSummary = el("seedsSummary");
const seedsPanel = el("seedsPanel");
const groupTabList = el("groupTabList");
const compareGroupButton = el("compareGroupButton");
const goButton = el("goButton");
const resetButton = el("resetButton");
const queryStatus = el("query-status");
const indexMeta = el("index-meta");
const landing = el("landing");
const landingPanelPathways = el("landingPanelPathways");
const landingPanelKeywords = el("landingPanelKeywords");
const landingPanelGenes = el("landingPanelGenes");
const landingPathwayInput = el("landingPathwayInput");
const landingPathwayMenu = el("landingPathwayMenu");
const landingPathwayCombobox = el("landingPathwayCombobox");
const landingKeywordTerms = el("landingKeywordTerms");
const landingKeywordList = el("landingKeywordList");
const landingKeywordCount = el("landingKeywordCount");
const landingKeywordSelectAll = el("landingKeywordSelectAll");
const landingKeywordClearVisible = el("landingKeywordClearVisible");
const landingCollectionHint = el("landingCollectionHint");
const landingGenesList = el("landingGenesList");
const landingGenesQCutoff = el("landingGenesQCutoff");
const landingGenesFind = el("landingGenesFind");
const landingGenesStatus = el("landingGenesStatus");
const landingGenesCount = el("landingGenesCount");
const landingGenesTable = el("landingGenesTable");
const landingGenesTableBody = landingGenesTable ? landingGenesTable.querySelector("tbody") : null;
const landingGenesSelectAll = el("landingGenesSelectAll");
const landingGenesClearVisible = el("landingGenesClearVisible");
const landingGenesAdd = el("landingGenesAdd");
const landingGenesBuild = el("landingGenesBuild");
const landingPanelScores = el("landingPanelScores");
const landingScoresList = el("landingScoresList");
const landingScoresQCutoff = el("landingScoresQCutoff");
const landingScoresFind = el("landingScoresFind");
const landingScoresStatus = el("landingScoresStatus");
const landingScoresCount = el("landingScoresCount");
const landingScoresTable = el("landingScoresTable");
const landingScoresTableBody = landingScoresTable ? landingScoresTable.querySelector("tbody") : null;
const landingScoresSelectAll = el("landingScoresSelectAll");
const landingScoresClearVisible = el("landingScoresClearVisible");
const landingScoresAdd = el("landingScoresAdd");
const landingScoresBuild = el("landingScoresBuild");
const landingSeedBar = el("landingSeedBar");
const landingSeedChips = el("landingSeedChips");
const fromGenesBuild = el("fromGenesBuild");
const results = el("results");
const resultMeta = el("result-meta");
const liveFilters = el("live-filters");
const corrSlider = el("corrSlider");
const pSlider = el("pSlider");
const corrSliderValue = el("corrSliderValue");
const pSliderValue = el("pSliderValue");
const networkSection = el("network-section");
const heatmapSection = el("heatmap-section");
const acrossSection = el("across-section");
const acrossKInput = el("acrossKInput");
const acrossStatus = el("acrossStatus");
const acrossTooltip = el("acrossTooltip");
const saveAcrossPngButton = el("saveAcrossPngButton");
const exportAcrossCsvButton = el("exportAcrossCsvButton");
const tableSection = el("table-section");
const nodeInfo = el("node-info");
const thresholdBanner = el("thresholdBanner");
const thresholdBannerText = el("thresholdBannerText");
const thresholdBannerClose = el("thresholdBannerClose");
const legendEl = el("legend");
const exportCsvButton = el("exportCsvButton");
const copyPathwaysButton = el("copyPathwaysButton");
const copyGenesButton = el("copyGenesButton");
const genesDialog = el("genesDialog");
const genesDialogTitle = el("genesDialogTitle");
const genesDialogMeta = el("genesDialogMeta");
const genesDialogList = el("genesDialogList");
const copyPathwayGenesButton = el("copyPathwayGenesButton");
const copyInterestGenesButton = el("copyInterestGenesButton");
const genesDialogClose = el("genesDialogClose");
const linksDialog = el("linksDialog");
const linksDialogTitle = el("linksDialogTitle");
const linksDialogMeta = el("linksDialogMeta");
const linksDialogList = el("linksDialogList");
const copyPathwayLinksButton = el("copyPathwayLinksButton");
const linksDialogClose = el("linksDialogClose");
const overlapDialog = el("overlapDialog");
const overlapDialogTitle = el("overlapDialogTitle");
const overlapDialogMeta = el("overlapDialogMeta");
const overlapCanvas = el("overlapCanvas");
const overlapDialogClose = el("overlapDialogClose");
const saveOverlapPngButton = el("saveOverlapPngButton");
const layoutSelect = el("layoutSelect");
const classicLegendNote = el("classicLegendNote");
const emLegendNote = el("emLegendNote");
const hubmapLegendNote = el("hubmapLegendNote");
const fitButton = el("fitButton");
const interestSearchButton = el("interestSearchButton");
const interestGenesPanel = el("interestGenesPanel");
const interestGenesClose = el("interestGenesClose");
const saveNetworkPngButton = el("saveNetworkPngButton");
const saveNetworkCsvButton = el("saveNetworkCsvButton");
const saveHeatmapPngButton = el("saveHeatmapPngButton");
const graphNodeTableBody = el("graphNodeTable").querySelector("tbody");
const graphNodeMeta = el("graphNodeMeta");
const graphShowAll = el("graphShowAll");
const graphAddInput = el("graphAddInput");
const graphAddButton = el("graphAddButton");
const graphAddMenu = el("graphAddMenu");
const copyLinkButton = el("copyLinkButton");
const aboutButton = el("aboutButton");
const aboutDialog = el("aboutDialog");
const bulkLookupDialog = el("bulkLookupDialog");
const bulkLookupTitle = el("bulkLookupTitle");
const bulkLookupTerms = el("bulkLookupTerms");
const bulkLookupCount = el("bulkLookupCount");
const bulkLookupList = el("bulkLookupList");
const bulkLookupSelectAll = el("bulkLookupSelectAll");
const bulkLookupClearVisible = el("bulkLookupClearVisible");
const bulkLookupDone = el("bulkLookupDone");
const fromGenesDialog = el("fromGenesDialog");
const fromGenesTitle = el("fromGenesTitle");
const fromGenesList = el("fromGenesList");
const fromGenesQCutoff = el("fromGenesQCutoff");
const fromGenesStatus = el("fromGenesStatus");
const fromGenesCount = el("fromGenesCount");
const fromGenesTable = el("fromGenesTable");
const fromGenesTableBody = fromGenesTable.querySelector("tbody");
const fromGenesSelectAll = el("fromGenesSelectAll");
const fromGenesClearVisible = el("fromGenesClearVisible");
const fromGenesDone = el("fromGenesDone");
const interestGenesList = el("interestGenesList");
const interestGenesApply = el("interestGenesApply");
const interestGenesFromLookup = el("interestGenesFromLookup");
const interestGenesClear = el("interestGenesClear");
const interestGenesStatus = el("interestGenesStatus");
const interestLegendNote = el("interestLegendNote");
const scoreLegendNote = el("scoreLegendNote");
const githubLink = el("githubLink");
const docsLink = el("docsLink");
const apiLink = el("apiLink");
const citeButton = el("citeButton");
const citeDialog = el("citeDialog");
const homeLink = el("homeLink");
const homeBrand = el("homeBrand");

el("data-base-url-display").textContent = DATA_BASE_URL;
if (typeof GITHUB_REPO_URL === "string" && GITHUB_REPO_URL) {
  githubLink.href = GITHUB_REPO_URL;
  githubLink.hidden = false;
}
if (docsLink) {
  const docsUrl = typeof DOCUMENTATION_URL === "string" && DOCUMENTATION_URL
    ? DOCUMENTATION_URL
    : "documentation.html";
  docsLink.href = docsUrl;
  docsLink.hidden = false;
}
if (apiLink) {
  apiLink.href = "api.html";
  apiLink.hidden = false;
}

// ---------- App state ----------
let tissuesIndexData = null;
let currentTissueId = null;
let pathwayIndexData = null; // full pathway_index.json for the current tissue
// Edge records inside a slice file identify the OTHER pathway by its raw
// pathway_name (that's all the ETL stores per-edge - see
// scripts/prepare_pcxn_dataset.py's write_json_slice), not by pathway_id.
// Slice filenames, however, are the slugified pathway_id (colons etc.
// replaced - see slugify() in that same script). So fetching a neighbor's
// (or a query member's) own slice requires translating name -> id first;
// this map (keyed by the display-facing pathway_name) does that and doubles
// as the lookup for per-node metadata (collection/source_db) on click.
let pathwayByName = new Map(); // pathway_name -> index entry
let pColumn = null; // e.g. "neg_log10_p_value" or "p_value"
let fdrColumn = null;
let pvalueMode = "raw";

let lastQuery = null; // {groupByName, groups: [{id,name,color,pathways:[name,...]}], corrCutOff, fdrCutOff}
let cachedEdges = null; // unfiltered induced-subgraph edges for the active tissue
let cachedMaxAbsCorr = 0;
let corrManuallyAdjusted = false;
let tissueResults = {}; // tissue_id -> {status, edges, neighborNames, failedQueryNames, failedNames, maxAbsCorr, errorMessage}
let activeTissueId = null;
let selectedTissues = []; // tissue_id[] in tissues_index order
let tissueMenuItems = [];
let tissueMenuIndex = -1;

let cy = null;
let networkStyle = "enrichmentmap";
let fullNodeNames = false;
let nodeLabelSize = "medium";
let nodeLabelFont = "sans";
let dataTable = null;
let cxChart = null;
let hiddenGraphNames = new Set();
let graphAddItems = [];
let graphAddIndex = -1;

const ROUTING_PARAMS = ["data", "dataBase", "base"];
const MAX_TOTAL_FETCHES = 300;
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
  const hide = groups.length <= 1;
  for (const g of groups) {
    const btn = g.rowEl.querySelector(".remove-group-btn");
    btn.hidden = hide;
  }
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
  if (ids.length <= 2) return ids.join(", ");
  return `${ids.length} tissues`;
}

function updateTissueSummary() {
  tissueSummary.textContent = tissueSummaryText();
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
    label.textContent = id;
    label.title = id;
    chip.appendChild(label);
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "chip-remove";
    removeBtn.setAttribute("aria-label", `Remove ${id}`);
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

function fetchWouldExceedCap() {
  const plan = plannedFetchCount();
  return plan.seedCount > 0 && plan.total > MAX_TOTAL_FETCHES;
}

function updateFetchCounter() {
  const plan = plannedFetchCount();
  const over = fetchWouldExceedCap();
  const maxTissuesOneSeed = Math.max(1, Math.floor(MAX_TOTAL_FETCHES / Math.max(1, 1 + plan.topN)));
  if (plan.seedCount === 0) {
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
    fetchCounterEl.textContent = `${plan.seedCount} pathway(s) across ${groups.length} group(s) → ${plan.perTissue} file(s) × ${plan.tissueCount} tissue(s) = ${plan.total} (limit ${MAX_TOTAL_FETCHES}).`;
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
      label.textContent = `${g.name} (${g.pathways.length})`;
      btn.appendChild(label);
      btn.addEventListener("click", () => setActiveGroup(g.id));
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
  updateFetchCounter();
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
    label.textContent = p.pathway_name;
    label.title = p.pathway_name;
    chip.appendChild(label);
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "chip-remove";
    removeBtn.setAttribute("aria-label", `Remove ${p.pathway_name}`);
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
      <button type="button" class="remove-group-btn text-btn" aria-label="Remove group">×</button>
    </div>
    <div class="chip-list"></div>
    <div class="combobox">
      <input type="text" class="group-pathway-input" placeholder="Add a pathway…" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-controls="menu-${group.id}" aria-expanded="false">
      <ul id="menu-${group.id}" class="combobox-menu" role="listbox" hidden></ul>
    </div>
    <div class="group-lookup">
      <p class="group-lookup-label">Bulk lookup</p>
      <div class="group-lookup-actions">
        <button type="button" class="bulk-lookup-btn text-btn">Keywords</button>
        <button type="button" class="from-genes-btn text-btn">Genes</button>
      </div>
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
      bulkLookupTitle.textContent = `Keywords — ${group.name}`;
    }
    if (fromGenesDialog.open && fromGenesGroup === group) {
      fromGenesTitle.textContent = `Genes — ${group.name}`;
    }
  });

  const removeBtn = row.querySelector(".remove-group-btn");
  removeBtn.addEventListener("click", () => removeGroup(group.id));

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

// ---------- Small helpers ----------
// Additive, not overwrite: a query can fail in more than one independent
// way in the same run (e.g. a neighbor fetch 404 AND a render library
// missing), and both should stay visible rather than the later one
// clobbering the earlier one.
function showError(message) {
  const current = errorBannerText.textContent;
  errorBannerText.textContent = current ? `${current}\n${message}` : message;
  errorBanner.hidden = false;
}
function clearError() {
  errorBanner.hidden = true;
  errorBannerText.textContent = "";
}
function setStatus(message) {
  queryStatus.textContent = message || "";
}
let queryBusy = false;
function setBusy(isBusy) {
  queryBusy = isBusy;
  goButton.disabled = isBusy || fetchWouldExceedCap();
  goButton.textContent = isBusy ? "…" : "Build network";
}
function showResults(visible) {
  results.hidden = !visible;
  updateLandingState();
}

function primaryGroup() {
  if (groups.length === 0) addGroupRow(makeGroup());
  return groups[0];
}

function setStartMode(mode, writeUrl) {
  const next = mode === "keywords" || mode === "genes" || mode === "scores" ? mode : "pathways";
  startMode = next;
  document.querySelectorAll(".landing-tab").forEach((btn) => {
    const on = btn.dataset.start === next;
    btn.setAttribute("aria-selected", on ? "true" : "false");
  });
  if (landingPanelPathways) landingPanelPathways.hidden = next !== "pathways";
  if (landingPanelKeywords) landingPanelKeywords.hidden = next !== "keywords";
  if (landingPanelGenes) landingPanelGenes.hidden = next !== "genes";
  if (landingPanelScores) landingPanelScores.hidden = next !== "scores";
  if (next === "pathways") closeLandingPathwayMenu();
  if (next === "keywords") renderLandingKeywords();
  updateLandingCollectionHint();
  if (writeUrl) writeUrlState();
}

function updateLandingCollectionHint() {
  if (!landingCollectionHint) return;
  const label = collectionSelect.value ? sourceDbLabel(collectionSelect.value) : "All";
  landingCollectionHint.textContent =
    collectionSelect.value
      ? `Searching ${label} only. Switch Database/Collection to All to search every source.`
      : "Matches pathway names in the current database/collection (All by default).";
}

function updateLandingState() {
  if (!landing) return;
  const seedCount = flattenQuerySet().length;
  const showing = results && !results.hidden;
  landing.hidden = showing;
  queryForm.hidden = seedCount === 0 && !showing;
  const mainEl = document.querySelector("main");
  mainEl.classList.toggle("landing-only", seedCount === 0 && !showing);
  mainEl.classList.toggle("has-results", showing);
  mainEl.classList.remove("query-dock-bottom");
  renderLandingSeedChips();
  if (!showing && startMode === "keywords") renderLandingKeywords();
  if (!showing && startMode === "genes") syncLandingGeneCheckboxes();
  if (!showing && startMode === "scores") syncLandingScoreCheckboxes();
}

function renderLandingSeedChips() {
  if (!landingSeedBar || !landingSeedChips) return;
  landingSeedChips.innerHTML = "";
  const seeds = [];
  for (const g of groups) {
    for (const p of g.pathways) seeds.push({ group: g, pathway: p });
  }
  landingSeedBar.hidden = seeds.length === 0 || (results && !results.hidden);
  for (const { group, pathway } of seeds) {
    const chip = document.createElement("span");
    chip.className = "chip";
    const label = document.createElement("span");
    label.className = "chip-label";
    label.textContent = pathway.pathway_name;
    label.title = pathway.pathway_name;
    chip.appendChild(label);
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "chip-remove";
    removeBtn.setAttribute("aria-label", `Remove ${pathway.pathway_name}`);
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => {
      group.pathways = group.pathways.filter((x) => x.pathway_name !== pathway.pathway_name);
      renderChips(group);
      syncMenuCheckbox(group, pathway.pathway_name, false);
      syncBulkCheckbox(pathway.pathway_name, false);
      syncFromGenesCheckbox(pathway.pathway_name, false);
      syncLandingPathwayCheckbox(pathway.pathway_name, false);
    });
    chip.appendChild(removeBtn);
    landingSeedChips.appendChild(chip);
  }
}

async function fetchJSON(path, options) {
  const url = `${DATA_BASE_URL}/${path}`;
  let res;
  try {
    res = await fetch(url, options);
  } catch (networkErr) {
    throw new Error(`Network error fetching ${url}: ${networkErr.message}`);
  }
  if (!res.ok) {
    throw new Error(`Fetch failed (${res.status} ${res.statusText}): ${url}`);
  }
  return res.json();
}

function pathwaySliceSlugs(pathwayId) {
  const slugs = [];
  const add = (s) => {
    if (s && !slugs.includes(s)) slugs.push(s);
  };
  add(pathwayId);
  if (pathwayId && pathwayId.startsWith("Pathway.")) {
    add(pathwayId.slice("Pathway.".length));
  } else if (pathwayId) {
    add(`Pathway.${pathwayId}`);
  }
  return slugs;
}

async function fetchPathwaySlice(tissueId, pathwayId) {
  let lastErr;
  for (const slug of pathwaySliceSlugs(pathwayId)) {
    try {
      return await fetchJSON(`${tissueId}/pathways/${slug}.json`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

function passesFdrCutoff(edge, fdrCutOff) {
  if (fdrColumn == null || edge[fdrColumn] == null) return false;
  if (pvalueMode === "neg_log10") {
    return edge[fdrColumn] > -Math.log10(fdrCutOff);
  }
  return edge[fdrColumn] < fdrCutOff;
}

// Render-friendly metric display: convert neg_log10 storage back to an
// ordinary p-value-looking string, since that's what a human expects to read
// even though the on-disk/filtering representation is log-transformed.
function formatMetric(value) {
  if (value === null || value === undefined) return "";
  if (pvalueMode === "neg_log10") {
    return Math.pow(10, -value).toExponential(2);
  }
  return typeof value === "number" ? value.toExponential(2) : String(value);
}
function formatCorrelation(value) {
  return typeof value === "number" ? value.toFixed(3) : String(value);
}

function floorCorr(value) {
  return Math.floor(Math.abs(Number(value) || 0) * 100) / 100;
}

function formatCorrCutoff(value) {
  return Number(value).toFixed(2);
}

function defaultThresholdMeta(corrCutOff) {
  const requested = Number(corrCutOff) || 0;
  return {
    requestedCorr: requested,
    effectiveCorr: requested,
    relaxed: false,
    inclusive: false,
    message: "",
    kind: "ok",
  };
}

function hideThresholdBanner() {
  if (!thresholdBanner) return;
  thresholdBanner.hidden = true;
  thresholdBanner.classList.remove("is-error");
  if (thresholdBannerText) thresholdBannerText.textContent = "";
}

function showThresholdBanner(message, kind) {
  if (!thresholdBanner || !thresholdBannerText) return;
  if (!message) {
    hideThresholdBanner();
    return;
  }
  thresholdBannerText.textContent = message;
  thresholdBanner.classList.toggle("is-error", kind === "none");
  thresholdBanner.hidden = false;
}

function syncCorrControls(value, writeUrl = true) {
  const n = Number(value);
  const str = Number.isFinite(n) ? String(n) : "0";
  corrCutoffInput.value = str;
  if (Number(corrSlider.max) < n) corrSlider.max = n;
  corrSlider.value = str;
  updateSliderLabels();
  if (writeUrl) writeUrlState();
}

function applyThresholdUi(cache) {
  if (!cache || cache.status === "error") {
    hideThresholdBanner();
    return;
  }
  if (!corrManuallyAdjusted && cache.effectiveCorr != null) {
    syncCorrControls(cache.effectiveCorr);
  }
  if (cache.thresholdMessage) showThresholdBanner(cache.thresholdMessage, cache.thresholdKind);
  else hideThresholdBanner();
}

function resolveDynamicThreshold(sigEdges, { corrCutoff, fdrCutoff, topN, tissueId }) {
  const requested = Number(corrCutoff) || 0;
  const fdr = Number(fdrCutoff);
  const n = Math.max(0, parseInt(topN, 10) || 0);
  const tissue = tissueId || "this tissue";
  const fdrLabel = Number.isFinite(fdr) ? String(fdr) : "the cutoff";
  const base = defaultThresholdMeta(requested);
  if (n <= 0) {
    return { ...base, edges: sigEdges.filter((e) => Math.abs(e.correlation) > requested) };
  }
  const meeting = sigEdges.filter((e) => Math.abs(e.correlation) > requested);
  if (meeting.length >= n) {
    return { ...base, edges: meeting.slice(0, n) };
  }
  if (sigEdges.length >= n) {
    const taken = sigEdges.slice(0, n);
    const effectiveCorr = floorCorr(taken[n - 1].correlation);
    return {
      edges: taken,
      requestedCorr: requested,
      effectiveCorr,
      relaxed: true,
      inclusive: true,
      kind: "lowered",
      message: `Correlation threshold automatically lowered from ${formatCorrCutoff(requested)} to ${formatCorrCutoff(effectiveCorr)} to display top ${n} correlating pathways.`,
    };
  }
  if (sigEdges.length > 0) {
    const taken = sigEdges.slice();
    const effectiveCorr = floorCorr(taken[taken.length - 1].correlation);
    return {
      edges: taken,
      requestedCorr: requested,
      effectiveCorr,
      relaxed: true,
      inclusive: true,
      kind: "partial",
      message: `Only ${taken.length} statistically significant pathways found. Threshold lowered to ${formatCorrCutoff(effectiveCorr)} to display all available matches.`,
    };
  }
  return {
    ...base,
    edges: [],
    kind: "none",
    message: `No statistically significant correlating pathways (FDR <= ${fdrLabel}) exist for this pathway in ${tissue}.`,
  };
}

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
  params.set("fdr", pCutoffInput.value);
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
  if (start === "keywords" || start === "genes" || start === "scores" || start === "pathways") {
    setStartMode(start, false);
  }
  if (params.get("collection") && collectionSelect.querySelector(`option[value="${CSS.escape(params.get("collection"))}"]`)) {
    collectionSelect.value = params.get("collection");
  }
  if (params.get("topN")) topNInput.value = params.get("topN");
  if (params.get("corr")) corrCutoffInput.value = params.get("corr");
  if (params.get("fdr")) pCutoffInput.value = params.get("fdr");
  else if (params.get("p")) pCutoffInput.value = params.get("p");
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
  } else if (tabParam === "network" || tabParam === "table" || tabParam === "heatmap") {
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

// ---------- Bootstrap: load tissues, then pathway index ----------
async function init() {
  try {
    tissuesIndexData = await fetchJSON("tissues_index.json", { cache: "no-store" });
  } catch (err) {
    showError(`Could not load tissues_index.json from ${DATA_BASE_URL}. ${err.message}`);
    return;
  }
  if (!tissuesIndexData.tissues || tissuesIndexData.tissues.length === 0) {
    showError("tissues_index.json has no tissues.");
    return;
  }
  const initialTissues = parseUrlTissues();
  populateTissueList(initialTissues);
  const initialTissue = referenceTissueId(initialTissues);
  await loadTissue(initialTissue);
  applyUrlFields();
  if (flattenQuerySet().length > 0) {
    await onGo();
  } else {
    updateLandingState();
  }
}

function allTissueEntries() {
  const list = tissuesIndexData && tissuesIndexData.tissues ? tissuesIndexData.tissues.slice() : [];
  list.sort((a, b) => {
    if (a.tissue_id === "combined") return -1;
    if (b.tissue_id === "combined") return 1;
    return a.tissue_id.localeCompare(b.tissue_id);
  });
  return list;
}

function filteredTissues(query) {
  const needle = query.trim().toLowerCase();
  const list = allTissueEntries();
  if (!needle) return list;
  return list.filter((t) => t.tissue_id.toLowerCase().includes(needle));
}

function syncTissueMenuCheckboxes() {
  const selected = new Set(selectedTissues);
  tissueList.querySelectorAll("li[data-tissue]").forEach((li) => {
    const box = li.querySelector("input[type=checkbox]");
    if (box) box.checked = selected.has(li.dataset.tissue);
  });
}

function highlightTissueItem() {
  tissueMenuItems.forEach((item, i) => {
    item.setAttribute("aria-selected", i === tissueMenuIndex ? "true" : "false");
  });
  const active = tissueMenuItems[tissueMenuIndex];
  if (active) {
    active.scrollIntoView({ block: "nearest" });
    tissueFilter.setAttribute("aria-activedescendant", active.id);
  } else {
    tissueFilter.removeAttribute("aria-activedescendant");
  }
}

function renderTissueMenu() {
  const matches = filteredTissues(tissueFilter.value);
  tissueList.innerHTML = "";
  tissueMenuItems = [];
  tissueMenuIndex = -1;
  tissueFilter.removeAttribute("aria-activedescendant");
  if (matches.length === 0) {
    const empty = document.createElement("li");
    empty.className = "combo-empty";
    empty.textContent = "No matching tissues";
    tissueList.appendChild(empty);
    return;
  }
  const selected = new Set(selectedTissues);
  const frag = document.createDocumentFragment();
  for (const t of matches) {
    const li = document.createElement("li");
    li.id = `tissue-option-${t.tissue_id}`;
    li.setAttribute("role", "option");
    li.dataset.tissue = t.tissue_id;
    const checked = selected.has(t.tissue_id);
    li.innerHTML = `<div class="combo-option"><input type="checkbox" tabindex="-1"${
      checked ? " checked" : ""
    }><span class="combo-text"><span class="combo-name">${escapeHtml(t.tissue_id)}</span></span></div>`;
    li.addEventListener("mousedown", (evt) => {
      evt.preventDefault();
      toggleTissue(t.tissue_id);
    });
    frag.appendChild(li);
    tissueMenuItems.push(li);
  }
  tissueList.appendChild(frag);
}

function openTissueMenu() {
  if (!tissuesIndexData) return;
  tissueMenu.hidden = false;
  tissueSummary.setAttribute("aria-expanded", "true");
  tissueFilter.setAttribute("aria-expanded", "true");
  renderTissueMenu();
  tissueFilter.focus();
}

function closeTissueMenu() {
  if (selectedTissues.length === 0) {
    setTissueChecks(defaultTissueIds());
    updateFetchCounter();
    writeUrlState();
    const ref = referenceTissueId();
    if (ref && ref !== currentTissueId) loadTissue(ref);
  }
  tissueMenu.hidden = true;
  tissueSummary.setAttribute("aria-expanded", "false");
  tissueFilter.setAttribute("aria-expanded", "false");
  tissueFilter.removeAttribute("aria-activedescendant");
  tissueFilter.value = "";
  tissueList.innerHTML = "";
  tissueMenuItems = [];
  tissueMenuIndex = -1;
}

function populateTissueList(selectedIds) {
  setTissueChecks(selectedIds);
  updateFetchCounter();
}

async function toggleTissue(tissueId) {
  if (selectedTissues.includes(tissueId)) {
    setTissueChecks(selectedTissues.filter((id) => id !== tissueId));
  } else {
    setTissueChecks([...selectedTissues, tissueId]);
  }
  await onTissueChange();
}

async function onTissueChange() {
  const ids = selectedTissueIds();
  updateFetchCounter();
  writeUrlState();
  const ref = referenceTissueId(ids);
  if (ref && ref !== currentTissueId) {
    await loadTissue(ref);
  }
}

async function loadTissue(tissueId) {
  clearError();
  setStatus("Loading pathway index…");
  const manifestEntry = tissuesIndexData.tissues.find((t) => t.tissue_id === tissueId);
  if (!manifestEntry) {
    showError(`Unknown tissue: ${tissueId}`);
    return;
  }
  try {
    pathwayIndexData = await fetchJSON(manifestEntry.pathway_index, { cache: "no-store" });
  } catch (err) {
    showError(`Could not load pathway_index.json for tissue '${tissueId}'. ${err.message}`);
    return;
  }
  currentTissueId = tissueId;
  pColumn = pathwayIndexData.columns.p_value;
  fdrColumn = pathwayIndexData.columns.fdr;
  pvalueMode = pathwayIndexData.pvalue_mode;

  pathwayByName = new Map();
  for (const p of pathwayIndexData.pathways) {
    pathwayByName.set(p.pathway_name, p);
    if (p.pathway_name.startsWith("Pathway.")) {
      pathwayByName.set(p.pathway_name.slice("Pathway.".length), p);
    } else {
      pathwayByName.set(`Pathway.${p.pathway_name}`, p);
    }
  }

  populateCollectionSelect();
  closeAllGroupMenus();
  indexMeta.textContent = "";
  setStatus(`${pathwayIndexData.pathways.length} pathways loaded for '${tissueId}'.`);
}

const SOURCE_DB_LABELS = {
  REACTOME: "Reactome",
  WP: "WikiPathways",
  KEGG: "KEGG",
  BIOCARTA: "BioCarta",
  PID: "PID",
  SA: "SA",
  SIG: "Sig",
  WNT: "Wnt",
  NABA: "NABA",
};

function sourceDbLabel(id) {
  return SOURCE_DB_LABELS[id] || id;
}

function pathwayMetaLabel(p) {
  return p && p.source_db ? sourceDbLabel(p.source_db) : "";
}

function sourceDbSummary() {
  const counts = {};
  const pathways = pathwayIndexData && Array.isArray(pathwayIndexData.pathways) ? pathwayIndexData.pathways : [];
  for (const p of pathways) {
    const id = p.source_db;
    if (!id) continue;
    counts[id] = (counts[id] || 0) + 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function pathwayMatchesCollection(p) {
  const selected = collectionSelect.value;
  if (!selected) return true;
  return p.source_db === selected;
}


function populateCollectionSelect() {
  const previous = collectionSelect.value;
  collectionSelect.innerHTML = '<option value="">All</option>';
  for (const [id, count] of sourceDbSummary()) {
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = `${sourceDbLabel(id)} (${count})`;
    collectionSelect.appendChild(opt);
  }
  if (previous && collectionSelect.querySelector(`option[value="${CSS.escape(previous)}"]`)) {
    collectionSelect.value = previous;
  }
}

function findPathwayByName(name) {
  if (!pathwayIndexData || !Array.isArray(pathwayIndexData.pathways) || !name) return null;
  const needle = String(name).trim().toLowerCase();
  if (!needle) return null;
  const aliases = [needle];
  if (needle.startsWith("pathway.")) aliases.push(needle.slice("pathway.".length));
  else aliases.push(`pathway.${needle}`);
  for (const p of pathwayIndexData.pathways) {
    const pname = p.pathway_name.toLowerCase();
    if (aliases.includes(pname)) return p;
  }
  return null;
}

function namesInOtherGroups(group) {
  const names = new Set();
  for (const g of groups) {
    if (g === group) continue;
    for (const p of g.pathways) names.add(p.pathway_name);
  }
  return names;
}

function groupHasPathway(group, name) {
  return group.pathways.some((p) => p.pathway_name === name);
}

function filteredPathways(query, excludeNames) {
  const q = (query || "").trim().toLowerCase();
  const matches = [];
  for (const p of pathwayIndexData.pathways || []) {
    if (!pathwayMatchesCollection(p)) continue;
    if (excludeNames.has(p.pathway_name)) continue;
    if (q && !p.pathway_name.toLowerCase().includes(q)) continue;
    matches.push(p);
  }
  return matches;
}

function syncMenuCheckbox(group, name, checked) {
  const cb = group.combobox;
  if (!cb || cb.menuEl.hidden) return;
  const li = cb.items.find((item) => item.dataset.name === name);
  if (!li) return;
  const box = li.querySelector("input[type=checkbox]");
  if (box) box.checked = checked;
}

function syncLandingPathwayCheckbox(name, checked) {
  if (!landingPathwayCb || landingPathwayCb.menuEl.hidden) return;
  const li = landingPathwayCb.items.find((item) => item.dataset.name === name);
  if (!li) return;
  const box = li.querySelector("input[type=checkbox]");
  if (box) box.checked = checked;
}

// ---------- Per-group combobox (generalizes what used to be one global combobox) ----------
function openPathwayMenu(cb, group) {
  if (!pathwayIndexData || !cb) return;
  const excluded = namesInOtherGroups(group);
  const selected = new Set(group.pathways.map((p) => p.pathway_name));
  const matches = filteredPathways(cb.inputEl.value, excluded);
  cb.menuEl.innerHTML = "";
  cb.items = [];
  cb.index = -1;
  if (matches.length === 0) {
    const empty = document.createElement("li");
    empty.className = "combo-empty";
    empty.textContent = "No matching pathways";
    cb.menuEl.appendChild(empty);
  } else {
    const frag = document.createDocumentFragment();
    for (const p of matches) {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      li.dataset.name = p.pathway_name;
      const checked = selected.has(p.pathway_name);
      li.innerHTML = `<div class="combo-option"><input type="checkbox" tabindex="-1"${
        checked ? " checked" : ""
      }><span class="combo-text"><span class="combo-name">${escapeHtml(p.pathway_name)}</span><span class="combo-meta">${escapeHtml(
        pathwayMetaLabel(p)
      )}</span></span></div>`;
      li.addEventListener("mousedown", (evt) => {
        evt.preventDefault();
        togglePathwayInGroup(group, p.pathway_name);
      });
      frag.appendChild(li);
      cb.items.push(li);
    }
    cb.menuEl.appendChild(frag);
  }
  cb.menuEl.hidden = false;
  cb.inputEl.setAttribute("aria-expanded", "true");
}

function closePathwayMenu(cb) {
  if (!cb) return;
  cb.menuEl.hidden = true;
  cb.menuEl.innerHTML = "";
  cb.items = [];
  cb.index = -1;
  cb.inputEl.setAttribute("aria-expanded", "false");
}

function openGroupMenu(group) {
  openPathwayMenu(group.combobox, group);
}

function closeGroupMenu(group) {
  closePathwayMenu(group.combobox);
}

function closeLandingPathwayMenu() {
  closePathwayMenu(landingPathwayCb);
}

function closeAllGroupMenus() {
  for (const g of groups) closeGroupMenu(g);
  closeLandingPathwayMenu();
}

function openLandingPathwayMenu() {
  openPathwayMenu(landingPathwayCb, primaryGroup());
}

function highlightGroupItem(group) {
  highlightComboboxItem(group.combobox);
}

function togglePathwayInGroup(group, name) {
  const entry = pathwayByName.get(name);
  if (!entry) return;
  if (namesInOtherGroups(group).has(name)) return;
  if (groupHasPathway(group, name)) {
    group.pathways = group.pathways.filter((p) => p.pathway_name !== name);
    renderChips(group);
    syncMenuCheckbox(group, name, false);
    syncBulkCheckbox(name, false);
    syncFromGenesCheckbox(name, false);
    syncLandingPathwayCheckbox(name, false);
    syncLandingKeywordCheckbox(name, false);
  } else {
    group.pathways.push(entry);
    if (group.pathways.length > CHIP_PREVIEW) group.chipsExpanded = true;
    renderChips(group);
    syncMenuCheckbox(group, name, true);
    syncBulkCheckbox(name, true);
    syncFromGenesCheckbox(name, true);
    syncLandingPathwayCheckbox(name, true);
    syncLandingKeywordCheckbox(name, true);
  }
}

function attachLandingPathwayEvents() {
  if (!landingPathwayCb) return;
  const { inputEl } = landingPathwayCb;
  inputEl.addEventListener("focus", openLandingPathwayMenu);
  inputEl.addEventListener("click", openLandingPathwayMenu);
  inputEl.addEventListener("input", openLandingPathwayMenu);
  inputEl.addEventListener("keydown", (evt) => {
    const cb = landingPathwayCb;
    const group = primaryGroup();
    if (evt.key === "Backspace" && inputEl.value === "" && group.pathways.length > 0) {
      evt.preventDefault();
      const removed = group.pathways[group.pathways.length - 1];
      group.pathways = group.pathways.slice(0, -1);
      renderChips(group);
      if (removed) {
        syncMenuCheckbox(group, removed.pathway_name, false);
        syncLandingPathwayCheckbox(removed.pathway_name, false);
      }
      return;
    }
    if (cb.menuEl.hidden && (evt.key === "ArrowDown" || evt.key === "ArrowUp")) {
      openLandingPathwayMenu();
    }
    if (cb.menuEl.hidden) return;
    if (evt.key === "ArrowDown") {
      evt.preventDefault();
      cb.index = Math.min(cb.items.length - 1, cb.index + 1);
      highlightComboboxItem(cb);
    } else if (evt.key === "ArrowUp") {
      evt.preventDefault();
      cb.index = Math.max(0, cb.index - 1);
      highlightComboboxItem(cb);
    } else if (evt.key === "Enter" && cb.index >= 0) {
      evt.preventDefault();
      togglePathwayInGroup(group, cb.items[cb.index].dataset.name);
    } else if (evt.key === "Escape") {
      evt.preventDefault();
      closeLandingPathwayMenu();
    }
  });
}

function highlightComboboxItem(cb) {
  cb.items.forEach((item, i) => item.setAttribute("aria-selected", i === cb.index ? "true" : "false"));
  const active = cb.items[cb.index];
  if (active) active.scrollIntoView({ block: "nearest" });
}

function attachGroupComboboxEvents(group) {
  const { inputEl } = group.combobox;
  inputEl.addEventListener("focus", () => openGroupMenu(group));
  inputEl.addEventListener("click", () => openGroupMenu(group));
  inputEl.addEventListener("input", () => openGroupMenu(group));
  inputEl.addEventListener("keydown", (evt) => {
    const cb = group.combobox;
    if (evt.key === "Backspace" && inputEl.value === "" && group.pathways.length > 0) {
      evt.preventDefault();
      const removed = group.pathways[group.pathways.length - 1];
      group.pathways = group.pathways.slice(0, -1);
      renderChips(group);
      if (removed) syncMenuCheckbox(group, removed.pathway_name, false);
      return;
    }
    if (cb.menuEl.hidden && (evt.key === "ArrowDown" || evt.key === "ArrowUp")) {
      openGroupMenu(group);
    }
    if (cb.menuEl.hidden) return;
    if (evt.key === "ArrowDown") {
      evt.preventDefault();
      cb.index = Math.min(cb.items.length - 1, cb.index + 1);
      highlightGroupItem(group);
    } else if (evt.key === "ArrowUp") {
      evt.preventDefault();
      cb.index = Math.max(0, cb.index - 1);
      highlightGroupItem(group);
    } else if (evt.key === "Enter" && cb.index >= 0) {
      evt.preventDefault();
      togglePathwayInGroup(group, cb.items[cb.index].dataset.name);
    } else if (evt.key === "Escape") {
      evt.preventDefault();
      closeGroupMenu(group);
    }
  });
}

// ---------- Bulk pathway lookup (per-group dialog over the same index) ----------
function parseBulkTerms(text) {
  const seen = new Set();
  const terms = [];
  for (const raw of (text || "").split(/[\n,;]+/)) {
    const term = raw.trim().toLowerCase();
    if (!term || seen.has(term)) continue;
    seen.add(term);
    terms.push(term);
  }
  return terms;
}

function bulkLookupMode() {
  const checked = document.querySelector('input[name="bulkLookupMode"]:checked');
  return checked && checked.value === "and" ? "and" : "or";
}

function bulkFilteredPathways(terms, mode, excludeNames) {
  const matches = [];
  for (const p of pathwayIndexData.pathways || []) {
    if (!pathwayMatchesCollection(p)) continue;
    if (excludeNames.has(p.pathway_name)) continue;
    const name = p.pathway_name.toLowerCase();
    const hit = mode === "and" ? terms.every((t) => name.includes(t)) : terms.some((t) => name.includes(t));
    if (hit) matches.push(p);
  }
  return matches;
}

function syncBulkCheckbox(name, checked) {
  if (!bulkLookupDialog.open) return;
  const li = bulkLookupItems.find((item) => item.dataset.name === name);
  if (!li) return;
  const box = li.querySelector("input[type=checkbox]");
  if (box) box.checked = checked;
}

function landingKeywordMode() {
  const checked = document.querySelector('input[name="landingKeywordMode"]:checked');
  return checked && checked.value === "and" ? "and" : "or";
}

function syncLandingKeywordCheckbox(name, checked) {
  const li = landingKeywordItems.find((item) => item.dataset.name === name);
  if (!li) return;
  const box = li.querySelector("input[type=checkbox]");
  if (box) box.checked = checked;
}

function renderLandingKeywords() {
  if (!landingKeywordList) return;
  landingKeywordList.innerHTML = "";
  landingKeywordItems = [];
  const terms = parseBulkTerms(landingKeywordTerms ? landingKeywordTerms.value : "");
  if (!pathwayIndexData || terms.length === 0) {
    if (landingKeywordCount) landingKeywordCount.textContent = "";
    const empty = document.createElement("li");
    empty.className = "bulk-lookup-empty";
    empty.textContent = "Paste one or more terms to search.";
    landingKeywordList.appendChild(empty);
    return;
  }
  const group = primaryGroup();
  const selected = new Set(group.pathways.map((p) => p.pathway_name));
  const matches = bulkFilteredPathways(terms, landingKeywordMode(), namesInOtherGroups(group));
  const n = matches.length;
  if (landingKeywordCount) landingKeywordCount.textContent = n === 1 ? "1 matching pathway" : `${n} matching pathways`;
  if (n === 0) {
    const empty = document.createElement("li");
    empty.className = "bulk-lookup-empty";
    empty.textContent = "No matching pathways";
    landingKeywordList.appendChild(empty);
    return;
  }
  const frag = document.createDocumentFragment();
  for (const p of matches) {
    const li = document.createElement("li");
    li.setAttribute("role", "option");
    li.dataset.name = p.pathway_name;
    const checked = selected.has(p.pathway_name);
    li.innerHTML = `<div class="combo-option"><input type="checkbox" tabindex="-1"${
      checked ? " checked" : ""
    }><span class="combo-text"><span class="combo-name">${escapeHtml(p.pathway_name)}</span><span class="combo-meta">${escapeHtml(
      pathwayMetaLabel(p)
    )}</span></span></div>`;
    li.addEventListener("mousedown", (evt) => {
      evt.preventDefault();
      togglePathwayInGroup(group, p.pathway_name);
      syncLandingKeywordCheckbox(p.pathway_name, groupHasPathway(group, p.pathway_name));
    });
    frag.appendChild(li);
    landingKeywordItems.push(li);
  }
  landingKeywordList.appendChild(frag);
}

function setVisibleLandingKeywordSelection(checked) {
  const group = primaryGroup();
  const other = namesInOtherGroups(group);
  for (const li of landingKeywordItems) {
    const name = li.dataset.name;
    const has = groupHasPathway(group, name);
    if (checked && !has) {
      const entry = pathwayByName.get(name);
      if (entry && !other.has(name)) group.pathways.push(entry);
    } else if (!checked && has) {
      group.pathways = group.pathways.filter((p) => p.pathway_name !== name);
    }
  }
  renderChips(group);
  renderLandingKeywords();
}

function renderBulkLookupResults() {
  bulkLookupList.innerHTML = "";
  bulkLookupItems = [];
  const terms = parseBulkTerms(bulkLookupTerms.value);
  if (!bulkLookupGroup || !pathwayIndexData || terms.length === 0) {
    bulkLookupCount.textContent = "";
    const empty = document.createElement("li");
    empty.className = "bulk-lookup-empty";
    empty.textContent = "Paste one or more terms to search.";
    bulkLookupList.appendChild(empty);
    return;
  }
  const selected = new Set(bulkLookupGroup.pathways.map((p) => p.pathway_name));
  const matches = bulkFilteredPathways(terms, bulkLookupMode(), namesInOtherGroups(bulkLookupGroup));
  const n = matches.length;
  bulkLookupCount.textContent = n === 1 ? "1 matching pathway" : `${n} matching pathways`;
  if (n === 0) {
    const empty = document.createElement("li");
    empty.className = "bulk-lookup-empty";
    empty.textContent = "No matching pathways";
    bulkLookupList.appendChild(empty);
    return;
  }
  const frag = document.createDocumentFragment();
  for (const p of matches) {
    const li = document.createElement("li");
    li.setAttribute("role", "option");
    li.dataset.name = p.pathway_name;
    const checked = selected.has(p.pathway_name);
    li.innerHTML = `<div class="combo-option"><input type="checkbox" tabindex="-1"${
      checked ? " checked" : ""
    }><span class="combo-text"><span class="combo-name">${escapeHtml(p.pathway_name)}</span><span class="combo-meta">${escapeHtml(
      pathwayMetaLabel(p)
    )}</span></span></div>`;
    li.addEventListener("mousedown", (evt) => {
      evt.preventDefault();
      togglePathwayInGroup(bulkLookupGroup, p.pathway_name);
    });
    frag.appendChild(li);
    bulkLookupItems.push(li);
  }
  bulkLookupList.appendChild(frag);
}

function openBulkLookup(group) {
  if (!pathwayIndexData) return;
  closeAllGroupMenus();
  bulkLookupGroup = group;
  bulkLookupTitle.textContent = `Keywords — ${group.name}`;
  bulkLookupTerms.value = "";
  const orRadio = document.querySelector('input[name="bulkLookupMode"][value="or"]');
  if (orRadio) orRadio.checked = true;
  renderBulkLookupResults();
  bulkLookupDialog.showModal();
  bulkLookupTerms.focus();
}

function setVisibleBulkSelection(checked) {
  if (!bulkLookupGroup) return;
  const other = namesInOtherGroups(bulkLookupGroup);
  for (const li of bulkLookupItems) {
    const name = li.dataset.name;
    const has = groupHasPathway(bulkLookupGroup, name);
    if (checked && !has) {
      const entry = pathwayByName.get(name);
      if (entry && !other.has(name)) bulkLookupGroup.pathways.push(entry);
    } else if (!checked && has) {
      bulkLookupGroup.pathways = bulkLookupGroup.pathways.filter((p) => p.pathway_name !== name);
    }
  }
  renderChips(bulkLookupGroup);
  renderBulkLookupResults();
}

// ---------- From genes: ORA over the current collection, then add as seeds ----------
const logFactCache = [0];
function logFact(n) {
  if (n < 0) return Number.NEGATIVE_INFINITY;
  for (let i = logFactCache.length; i <= n; i++) {
    logFactCache[i] = logFactCache[i - 1] + Math.log(i);
  }
  return logFactCache[n];
}
function logChoose(n, k) {
  if (k < 0 || k > n) return Number.NEGATIVE_INFINITY;
  return logFact(n) - logFact(k) - logFact(n - k);
}
function logAddExp(a, b) {
  if (a === Number.NEGATIVE_INFINITY) return b;
  if (b === Number.NEGATIVE_INFINITY) return a;
  const m = Math.max(a, b);
  return m + Math.log(Math.exp(a - m) + Math.exp(b - m));
}
function hypergeomUpper(k, n, K, N) {
  if (k <= 0) return 1;
  if (n <= 0 || N <= 0 || k > n || k > K) return 0;
  const logDen = logChoose(N, n);
  if (!Number.isFinite(logDen)) return 0;
  let logSum = Number.NEGATIVE_INFINITY;
  const maxI = Math.min(n, K);
  for (let i = k; i <= maxI; i++) {
    const logTerm = logChoose(K, i) + logChoose(N - K, n - i) - logDen;
    if (Number.isFinite(logTerm)) logSum = logAddExp(logSum, logTerm);
  }
  if (logSum === Number.NEGATIVE_INFINITY) return 0;
  const p = Math.exp(logSum);
  return p > 1 ? 1 : p;
}
function bhAdjust(pvals) {
  const m = pvals.length;
  const q = new Array(m);
  if (m === 0) return q;
  const order = pvals.map((_, i) => i).sort((a, b) => pvals[a] - pvals[b]);
  let minQ = 1;
  for (let rank = m; rank >= 1; rank -= 1) {
    const i = order[rank - 1];
    minQ = Math.min(minQ, (pvals[i] * m) / rank);
    q[i] = minQ;
  }
  return q;
}
function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
  return sign * y;
}

function standardNormalCdf(z) {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

function twoSidedNormalP(z) {
  if (!Number.isFinite(z)) return 1;
  const p = 2 * (1 - standardNormalCdf(Math.abs(z)));
  if (p < 0) return 0;
  if (p > 1) return 1;
  return p;
}

function parseGeneScores(text) {
  const sums = new Map();
  const counts = new Map();
  const symbols = new Map();
  let nRows = 0;
  let nSkipped = 0;
  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    let parts;
    if (line.includes("\t")) parts = line.split("\t");
    else if (line.includes(",")) parts = line.split(",");
    else parts = line.split(/\s+/);
    parts = parts.map((p) => p.trim()).filter((p) => p !== "");
    if (parts.length < 2) {
      nSkipped += 1;
      continue;
    }
    const gene = parts[0].replace(/^["']|["']$/g, "");
    let score = Number(parts[1]);
    if (!Number.isFinite(score) && parts.length > 2) {
      for (let i = parts.length - 1; i >= 1; i -= 1) {
        const n = Number(parts[i]);
        if (Number.isFinite(n)) {
          score = n;
          break;
        }
      }
    }
    if (!gene || !Number.isFinite(score)) {
      nSkipped += 1;
      continue;
    }
    const key = gene.toUpperCase();
    nRows += 1;
    sums.set(key, (sums.get(key) || 0) + score);
    counts.set(key, (counts.get(key) || 0) + 1);
    if (!symbols.has(key)) symbols.set(key, gene);
  }
  const scores = new Map();
  let nDupes = 0;
  for (const [key, sum] of sums) {
    const n = counts.get(key) || 1;
    if (n > 1) nDupes += 1;
    scores.set(key, { symbol: symbols.get(key) || key, score: sum / n, key });
  }
  return { scores, nRows, nDupes, nSkipped };
}

function averageRanks(items) {
  const sorted = [...items].sort((a, b) => a.value - b.value);
  const rankByKey = new Map();
  const tieSizes = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i + 1;
    while (j < sorted.length && sorted[j].value === sorted[i].value) j += 1;
    const avgRank = (i + 1 + j) / 2;
    const t = j - i;
    if (t > 1) tieSizes.push(t);
    for (let k = i; k < j; k += 1) rankByKey.set(sorted[k].key, avgRank);
    i = j;
  }
  return { rankByKey, tieSizes, n: sorted.length };
}

function collectionMembershipUniverse() {
  const membershipPathways = (geneMembership && geneMembership.pathways) || {};
  const entrezToSymbol = (geneMembership && geneMembership.entrez_to_symbol) || {};
  const tested = [];
  const universe = new Set();
  const entrezUniverse = new Set();
  let skippedNoMembership = 0;
  for (const p of pathwayIndexData.pathways || []) {
    if (!pathwayMatchesCollection(p)) continue;
    const rec = membershipPathways[p.pathway_name];
    if (!rec) {
      skippedNoMembership += 1;
      continue;
    }
    const geneSet = new Set();
    for (const g of rec.genes || []) {
      const symbol = geneRecordSymbol(g);
      const entrez = geneRecordEntrez(g);
      if (symbol) {
        const key = symbol.toUpperCase();
        geneSet.add(key);
        universe.add(key);
      } else if (entrez) {
        geneSet.add(String(entrez));
      }
      if (entrez) {
        entrezUniverse.add(String(entrez));
        universe.add(String(entrez));
      }
    }
    tested.push({ p, rec, geneSet });
  }
  return { tested, universe, entrezUniverse, entrezToSymbol, skippedNoMembership };
}

function resolveScoreKey(token, universe, entrezToSymbol, entrezUniverse) {
  const upper = String(token || "").toUpperCase();
  if (/^\d+$/.test(token)) {
    const symbol = entrezToSymbol[token];
    if (symbol && universe.has(String(symbol).toUpperCase())) return String(symbol).toUpperCase();
    if (entrezUniverse.has(token) || universe.has(token)) return symbol ? String(symbol).toUpperCase() : token;
    return "";
  }
  if (universe.has(upper)) return upper;
  return "";
}

function scoreFromGeneRanks(scoreMap) {
  const { tested, universe, entrezUniverse, entrezToSymbol, skippedNoMembership } = collectionMembershipUniverse();
  const recognized = [];
  const unrecognized = [];
  const seen = new Set();
  const rankedItems = [];
  for (const rec of scoreMap.values()) {
    const key = resolveScoreKey(rec.symbol, universe, entrezToSymbol, entrezUniverse)
      || resolveScoreKey(rec.key, universe, entrezToSymbol, entrezUniverse);
    if (!key) {
      unrecognized.push(rec.symbol);
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);
    recognized.push(rec.symbol);
    rankedItems.push({ key, value: rec.score, symbol: rec.symbol });
  }
  const ranked = averageRanks(rankedItems);
  const N = ranked.n;
  const tieCorr = N < 2 ? 0 : ranked.tieSizes.reduce((s, t) => s + (t * t * t - t), 0) / (N * (N - 1));
  const rows = [];
  for (const t of tested) {
    let n1 = 0;
    let r1 = 0;
    for (const g of t.geneSet) {
      const rank = ranked.rankByKey.get(g);
      if (rank == null) continue;
      n1 += 1;
      r1 += rank;
    }
    const n2 = N - n1;
    if (n1 < 2 || n2 < 2) continue;
    const U = r1 - (n1 * (n1 + 1)) / 2;
    const auc = U / (n1 * n2);
    const mu = (n1 * n2) / 2;
    const sigma2 = ((n1 * n2) / 12) * (N + 1 - tieCorr);
    const z = sigma2 > 0 ? (U - mu) / Math.sqrt(sigma2) : 0;
    rows.push({
      name: t.p.pathway_name,
      size: t.rec.size || t.geneSet.size,
      n1,
      n2,
      overlap: n1,
      auc,
      z,
      pval: twoSidedNormalP(z),
    });
  }
  const qvals = bhAdjust(rows.map((r) => r.pval));
  rows.forEach((r, i) => {
    r.q = qvals[i];
  });
  rows.sort((a, b) => a.q - b.q || Math.abs(b.z) - Math.abs(a.z));
  return {
    rows,
    recognized,
    unrecognized,
    universeSize: N,
    skippedNoMembership,
    tested: tested.length,
    uploaded: scoreMap.size,
  };
}

function clearScoreOverlay() {
  pathwayScoreByName = new Map();
  scoreOverlayActive = false;
  scoreOverlayMeta = null;
  if (scoreLegendNote) scoreLegendNote.hidden = true;
}

function applyScoreOverlayRows(rows, meta) {
  pathwayScoreByName = new Map();
  for (const row of rows) pathwayScoreByName.set(row.name, row);
  scoreOverlayActive = rows.length > 0;
  scoreOverlayMeta = meta || null;
  if (scoreLegendNote) scoreLegendNote.hidden = !scoreOverlayActive;
}

function pathwayScoreRecord(name) {
  if (!scoreOverlayActive) return null;
  return pathwayScoreByName.get(name) || null;
}

function scoreIsCalled(rec) {
  if (!rec || !Number.isFinite(rec.z) || !Number.isFinite(rec.auc)) return false;
  if (Math.abs(rec.z) < SCORE_Z_DEAD) return false;
  if (rec.auc > SCORE_AUC_DEAD_LO && rec.auc < SCORE_AUC_DEAD_HI) return false;
  return true;
}

function formatAuc(value) {
  if (!Number.isFinite(value)) return "";
  return value.toFixed(2);
}

function formatZ(value) {
  if (!Number.isFinite(value)) return "";
  const n = value.toFixed(2);
  return value > 0 ? `+${n}` : n;
}

function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ar = (pa >> 16) & 255;
  const ag = (pa >> 8) & 255;
  const ab = pa & 255;
  const br = (pb >> 16) & 255;
  const bg = (pb >> 8) & 255;
  const bb = pb & 255;
  const u = Math.min(1, Math.max(0, t));
  const r = Math.round(ar + (br - ar) * u);
  const g = Math.round(ag + (bg - ag) * u);
  const bl = Math.round(ab + (bb - ab) * u);
  return `#${[r, g, bl].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

function aucToColor(auc) {
  const capped = Math.min(SCORE_AUC_HI, Math.max(SCORE_AUC_LO, auc));
  const mid = 0.5;
  if (capped <= mid) {
    const t = (capped - SCORE_AUC_LO) / (mid - SCORE_AUC_LO);
    return mixHex(SCORE_DOWN_COLOR, SCORE_MID_COLOR, t);
  }
  const t = (capped - mid) / (SCORE_AUC_HI - mid);
  return mixHex(SCORE_MID_COLOR, SCORE_UP_COLOR, t);
}

function edgeConcordanceStyle(correlation, sourceName, targetName) {
  if (!scoreOverlayActive) return "solid";
  const a = pathwayScoreRecord(sourceName);
  const b = pathwayScoreRecord(targetName);
  if (!scoreIsCalled(a) || !scoreIsCalled(b)) return "solid";
  const prod = Math.sign(a.z) * Math.sign(b.z);
  const rs = Math.sign(correlation);
  if (prod === 0 || rs === 0) return "solid";
  return prod === rs ? "solid" : "dashed";
}

function parseGeneTokens(text) {
  const tokens = [];
  const seen = new Set();
  for (const raw of (text || "").split(/[\n,;]+/)) {
    const token = raw.trim();
    if (!token) continue;
    const key = token.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tokens.push(token);
  }
  return tokens;
}
function formatQValue(value) {
  if (!Number.isFinite(value)) return "";
  if (value === 0) return "0";
  return value.toExponential(2);
}

async function ensureGeneMembership() {
  if (geneMembership) return geneMembership;
  if (geneMembershipError) throw geneMembershipError;
  try {
    geneMembership = await fetchJSON("gene_membership.json");
    return geneMembership;
  } catch (err) {
    geneMembershipError = err;
    throw err;
  }
}

function geneRecordSymbol(g) {
  if (!g) return "";
  if (typeof g === "string") return g;
  return g.symbol || "";
}

function geneRecordEntrez(g) {
  if (!g || typeof g === "string") return "";
  return g.entrez || "";
}

function geneRecordDescription(g) {
  if (!g || typeof g === "string") return "";
  return g.description || "";
}

function membershipRecord(pathwayName) {
  if (!geneMembership) return null;
  const map = geneMembership.pathways || {};
  if (map[pathwayName]) return map[pathwayName];
  if (pathwayName.startsWith("Pathway.")) return map[pathwayName.slice("Pathway.".length)] || null;
  return map[`Pathway.${pathwayName}`] || null;
}

function pathwayGeneRecords(pathwayName) {
  const rec = membershipRecord(pathwayName);
  return rec && Array.isArray(rec.genes) ? rec.genes : [];
}

function geneRecordMatchKeys(g) {
  const keys = [];
  const symbol = geneRecordSymbol(g);
  const entrez = geneRecordEntrez(g);
  if (symbol) keys.push(symbol.toUpperCase());
  if (entrez) keys.push(String(entrez).toUpperCase());
  return keys;
}

function resolveInterestTokens(tokens) {
  const matchKeys = new Set();
  const recognized = [];
  const unrecognized = [];
  const entrezToSymbol = (geneMembership && geneMembership.entrez_to_symbol) || {};
  const symbolUniverse = new Set();
  const entrezUniverse = new Set();
  const pathways = (geneMembership && geneMembership.pathways) || {};
  for (const rec of Object.values(pathways)) {
    for (const g of rec.genes || []) {
      const symbol = geneRecordSymbol(g);
      const entrez = geneRecordEntrez(g);
      if (symbol) symbolUniverse.add(symbol.toUpperCase());
      if (entrez) entrezUniverse.add(String(entrez));
    }
  }
  const seen = new Set();
  for (const token of tokens) {
    const upper = token.toUpperCase();
    let display = null;
    if (/^\d+$/.test(token)) {
      if (entrezToSymbol[token] || entrezUniverse.has(token)) {
        display = entrezToSymbol[token] || token;
        matchKeys.add(token);
        matchKeys.add(String(display).toUpperCase());
      }
    } else if (symbolUniverse.has(upper)) {
      display = token;
      matchKeys.add(upper);
    }
    if (!display) {
      unrecognized.push(token);
      continue;
    }
    const displayKey = String(display).toUpperCase();
    if (seen.has(displayKey)) continue;
    seen.add(displayKey);
    recognized.push(display);
  }
  return { matchKeys, recognized, unrecognized };
}

function geneRecordIsInterest(g) {
  if (!interestApplied || interestMatchKeys.size === 0) return false;
  return geneRecordMatchKeys(g).some((key) => interestMatchKeys.has(key));
}

function pathwayInterestHits(pathwayName) {
  if (!interestApplied || interestMatchKeys.size === 0) return [];
  const hits = [];
  const seen = new Set();
  for (const g of pathwayGeneRecords(pathwayName)) {
    if (!geneRecordIsInterest(g)) continue;
    const symbol = geneRecordSymbol(g) || geneRecordEntrez(g);
    const key = String(symbol).toUpperCase();
    if (!symbol || seen.has(key)) continue;
    seen.add(key);
    hits.push({
      symbol,
      entrez: geneRecordEntrez(g),
      description: geneRecordDescription(g),
    });
  }
  return hits;
}

function interestOverlayLine(pathwayName) {
  if (!interestApplied) return "";
  const hits = pathwayInterestHits(pathwayName);
  const total = interestRecognized.length;
  if (hits.length === 0) return `0 of ${total} genes of interest`;
  const names = hits.map((h) => h.symbol);
  const shown = names.slice(0, 8).join(", ");
  const more = names.length > 8 ? "…" : "";
  return `${hits.length} of ${total} genes of interest: ${shown}${more}`;
}

function graphPathwaysWithInterestHit() {
  if (!interestApplied || !cachedEdges) return 0;
  let count = 0;
  for (const row of graphRosterEntries()) {
    if (row.hidden) continue;
    if (pathwayInterestHits(row.name).length) count += 1;
  }
  return count;
}

function updateInterestStatus() {
  if (!interestGenesStatus) return;
  if (!interestApplied) {
    interestGenesStatus.textContent = "";
    if (interestLegendNote) interestLegendNote.hidden = true;
    return;
  }
  const rec = interestRecognized.length;
  const total = interestTokenCount;
  const unrec = interestUnrecognized.length;
  let text = `${rec} of ${total} gene${total === 1 ? "" : "s"} recognized`;
  if (unrec) text += ` · ${unrec} unrecognized`;
  if (cachedEdges) {
    const n = graphPathwaysWithInterestHit();
    text += ` · ${n} pathway${n === 1 ? "" : "s"} in this graph contain at least one`;
  }
  interestGenesStatus.textContent = text;
  if (interestLegendNote) interestLegendNote.hidden = rec === 0;
}

function applyInterestNodeClasses() {
  if (!isCyLive()) return;
  cy.batch(() => {
    cy.nodes().forEach((node) => {
      if (isClusterLabelNode(node)) {
        node.removeClass("interest-hit");
        return;
      }
      const name = node.data("fullName") || node.id();
      const hits = pathwayInterestHits(name);
      node.data("interestCount", hits.length);
      if (hits.length) node.addClass("interest-hit");
      else node.removeClass("interest-hit");
    });
  });
}

function refreshInterestOverlay() {
  updateInterestStatus();
  if (cachedEdges) renderGraphNodeTable();
  applyInterestNodeClasses();
}

function clearInterestState() {
  interestApplied = false;
  interestMatchKeys = new Set();
  interestRecognized = [];
  interestUnrecognized = [];
  interestTokenCount = 0;
  if (interestGenesList) interestGenesList.value = "";
  updateInterestStatus();
}

async function applyInterestOverlay() {
  const tokens = parseGeneTokens(interestGenesList ? interestGenesList.value : "");
  if (tokens.length === 0) {
    clearInterestState();
    refreshInterestOverlay();
    if (interestGenesStatus) {
      interestGenesStatus.textContent = "Paste gene symbols or Entrez IDs, then Apply.";
    }
    return;
  }
  if (interestGenesApply) interestGenesApply.disabled = true;
  try {
    await ensureGeneMembership();
    const resolved = resolveInterestTokens(tokens);
    interestApplied = true;
    interestMatchKeys = resolved.matchKeys;
    interestRecognized = resolved.recognized;
    interestUnrecognized = resolved.unrecognized;
    interestTokenCount = tokens.length;
    refreshInterestOverlay();
  } catch (err) {
    if (interestGenesStatus) {
      interestGenesStatus.textContent = `Could not load gene membership. ${err.message}`;
    }
  } finally {
    if (interestGenesApply) interestGenesApply.disabled = false;
  }
}

function useFromGenesListForInterest() {
  const dialogText = (fromGenesList && fromGenesList.value ? fromGenesList.value : "").trim();
  const landingText = (landingGenesList && landingGenesList.value ? landingGenesList.value : "").trim();
  const text = dialogText || landingText;
  if (!text) {
    if (interestGenesStatus) {
      interestGenesStatus.textContent = "Paste a gene list on Search/Select Pathways by Gene List or in Genes lookup first, or paste genes here.";
    }
    return;
  }
  interestGenesList.value = dialogText || landingText;
  applyInterestOverlay();
}

function onClearInterest() {
  clearInterestState();
  refreshInterestOverlay();
}

function pathwayGeneSymbols(pathwayName) {
  const seen = new Set();
  const symbols = [];
  for (const g of pathwayGeneRecords(pathwayName)) {
    const symbol = geneRecordSymbol(g);
    if (!symbol) continue;
    const key = symbol.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    symbols.push(symbol);
  }
  return symbols;
}

function visiblePathwayNames() {
  const names = new Set();
  for (const e of currentlyVisibleEdges()) {
    names.add(e.pathway_a);
    names.add(e.pathway_b);
  }
  return Array.from(names).sort((a, b) => a.localeCompare(b));
}

async function copyText(text, button, label) {
  try {
    await navigator.clipboard.writeText(text);
    if (button) {
      button.textContent = "Copied";
      setTimeout(() => {
        button.textContent = label;
      }, 1400);
    }
  } catch {
    showError("Could not copy automatically.");
  }
}

let genesDialogPathway = "";

async function openPathwayGenes(pathwayName) {
  genesDialogPathway = pathwayName;
  genesDialogTitle.textContent = pathwayName;
  genesDialogMeta.textContent = "Loading genes…";
  genesDialogList.innerHTML = "";
  copyPathwayGenesButton.hidden = true;
  if (copyInterestGenesButton) copyInterestGenesButton.hidden = true;
  genesDialog.showModal();
  try {
    await ensureGeneMembership();
  } catch (err) {
    genesDialogMeta.textContent = `Could not load gene membership. ${err.message}`;
    return;
  }
  renderPathwayGenesDialog(pathwayName);
}

function renderPathwayGenesDialog(pathwayName) {
  const records = pathwayGeneRecords(pathwayName);
  if (records.length === 0) {
    genesDialogMeta.textContent = "No gene membership for this pathway.";
    genesDialogList.innerHTML = `<p class="genes-dialog-empty">This pathway is not in the membership table.</p>`;
    copyPathwayGenesButton.hidden = true;
    if (copyInterestGenesButton) copyInterestGenesButton.hidden = true;
    return;
  }
  const ranked = records.map((g, i) => ({ g, i, hit: geneRecordIsInterest(g) }));
  ranked.sort((a, b) => Number(b.hit) - Number(a.hit) || a.i - b.i);
  const hitCount = ranked.filter((row) => row.hit).length;
  let meta = `${records.length} gene${records.length === 1 ? "" : "s"}`;
  if (interestApplied) {
    meta += ` · ${hitCount} of ${interestRecognized.length} genes of interest`;
  }
  genesDialogMeta.textContent = meta;
  copyPathwayGenesButton.hidden = false;
  if (copyInterestGenesButton) copyInterestGenesButton.hidden = !interestApplied || hitCount === 0;
  const rows = ranked
    .map((row) => {
      const g = row.g;
      const symbol = geneRecordSymbol(g) || geneRecordEntrez(g) || "—";
      const entrez = geneRecordEntrez(g);
      const desc = geneRecordDescription(g);
      const cls = row.hit ? ' class="is-interest"' : "";
      return `<tr${cls}><td>${escapeHtml(symbol)}</td><td>${escapeHtml(entrez)}</td><td>${escapeHtml(desc)}</td></tr>`;
    })
    .join("");
  genesDialogList.innerHTML = `<table><thead><tr><th>Symbol</th><th>Entrez</th><th>Description</th></tr></thead><tbody>${rows}</tbody></table>`;
}

async function copyVisiblePathways() {
  const names = visiblePathwayNames();
  if (names.length === 0) {
    showError("No pathways in the current edge table.");
    return;
  }
  await copyText(names.join("\n"), copyPathwaysButton, "Copy pathways");
}

async function copyVisiblePathwayGenes() {
  const names = visiblePathwayNames();
  if (names.length === 0) {
    showError("No pathways in the current edge table.");
    return;
  }
  try {
    await ensureGeneMembership();
  } catch (err) {
    showError(`Could not load gene membership. ${err.message}`);
    return;
  }
  const seen = new Set();
  const symbols = [];
  let missing = 0;
  for (const name of names) {
    const genes = pathwayGeneSymbols(name);
    if (genes.length === 0) missing += 1;
    for (const symbol of genes) {
      const key = symbol.toUpperCase();
      if (seen.has(key)) continue;
      seen.add(key);
      symbols.push(symbol);
    }
  }
  symbols.sort((a, b) => a.localeCompare(b));
  if (symbols.length === 0) {
    showError(
      missing === names.length
        ? "None of the pathways in the edge table have gene membership."
        : "No gene symbols to copy."
    );
    return;
  }
  await copyText(symbols.join("\n"), copyGenesButton, "Copy genes");
}

function scoreFromGenes(tokens) {
  const membershipPathways = geneMembership.pathways || {};
  const entrezToSymbol = geneMembership.entrez_to_symbol || {};
  const tested = [];
  const universe = new Set();
  let skippedNoMembership = 0;
  for (const p of pathwayIndexData.pathways || []) {
    if (!pathwayMatchesCollection(p)) continue;
    const rec = membershipPathways[p.pathway_name];
    if (!rec) {
      skippedNoMembership += 1;
      continue;
    }
    const geneSet = new Set(
      (rec.genes || []).map(geneRecordSymbol).filter(Boolean).map((g) => g.toUpperCase())
    );
    geneSet.forEach((g) => universe.add(g));
    tested.push({ p, rec, geneSet });
  }
  const recognized = [];
  const unrecognized = [];
  const seen = new Set();
  for (const token of tokens) {
    let symbol = /^\d+$/.test(token) ? entrezToSymbol[token] : token;
    if (!symbol) {
      unrecognized.push(token);
      continue;
    }
    const key = symbol.toUpperCase();
    if (!universe.has(key)) {
      unrecognized.push(token);
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);
    recognized.push(key);
  }
  const N = universe.size;
  const n = recognized.length;
  const querySet = new Set(recognized);
  const rows = [];
  for (const t of tested) {
    let overlap = 0;
    for (const g of querySet) {
      if (t.geneSet.has(g)) overlap += 1;
    }
    const size = t.rec.size || t.geneSet.size;
    const pval = hypergeomUpper(overlap, n, size, N);
    const fold = n && N && size ? overlap / n / (size / N) : 0;
    rows.push({
      name: t.p.pathway_name,
      size,
      overlap,
      fold,
      pval,
    });
  }
  const qvals = bhAdjust(rows.map((r) => r.pval));
  rows.forEach((r, i) => {
    r.q = qvals[i];
  });
  rows.sort((a, b) => a.q - b.q || a.pval - b.pval);
  return { rows, recognized, unrecognized, universeSize: N, skippedNoMembership, tested: tested.length };
}

function syncFromGenesCheckbox(name, checked) {
  if (!fromGenesDialog.open) return;
  const row = fromGenesItems.find((item) => item.dataset.name === name);
  if (!row) return;
  const box = row.querySelector("input[type=checkbox]");
  if (box) box.checked = checked;
}

function fromGenesEmptyRow(message) {
  const tr = document.createElement("tr");
  tr.className = "from-genes-empty";
  tr.innerHTML = `<td class="from-genes-empty" colspan="6">${escapeHtml(message)}</td>`;
  fromGenesTableBody.appendChild(tr);
}

function sortFromGenesHits(hits) {
  const mul = fromGenesSortDir === "asc" ? 1 : -1;
  return [...hits].sort((a, b) => {
    if (fromGenesSortKey === "name") {
      return a.name.localeCompare(b.name) * mul;
    }
    const av = Number(a[fromGenesSortKey]);
    const bv = Number(b[fromGenesSortKey]);
    const aMissing = !Number.isFinite(av);
    const bMissing = !Number.isFinite(bv);
    if (aMissing && bMissing) return 0;
    if (aMissing) return 1;
    if (bMissing) return -1;
    if (av === bv) return 0;
    return (av < bv ? -1 : 1) * mul;
  });
}

function updateFromGenesSortHeaders() {
  fromGenesTable.querySelectorAll("th[data-sort]").forEach((th) => {
    if (th.dataset.sort === fromGenesSortKey) {
      th.setAttribute("aria-sort", fromGenesSortDir === "asc" ? "ascending" : "descending");
    } else {
      th.setAttribute("aria-sort", "none");
    }
  });
}

function onFromGenesSortClick(evt) {
  const th = evt.target.closest("th[data-sort]");
  if (!th) return;
  const key = th.dataset.sort;
  if (fromGenesSortKey === key) {
    fromGenesSortDir = fromGenesSortDir === "asc" ? "desc" : "asc";
  } else {
    fromGenesSortKey = key;
    fromGenesSortDir = "asc";
  }
  updateFromGenesSortHeaders();
  if (lastFromGenesHits.length) renderFromGenesRows(lastFromGenesHits);
}

function renderFromGenesRows(hits, fallbackNote) {
  fromGenesTableBody.innerHTML = "";
  fromGenesItems = [];
  updateFromGenesSortHeaders();
  if (hits.length === 0) {
    fromGenesEmptyRow(fallbackNote || "No pathways to show.");
    return;
  }
  const ordered = sortFromGenesHits(hits);
  const selected = new Set(fromGenesGroup.pathways.map((p) => p.pathway_name));
  const frag = document.createDocumentFragment();
  for (const hit of ordered) {
    const tr = document.createElement("tr");
    tr.dataset.name = hit.name;
    const checked = selected.has(hit.name);
    tr.innerHTML = `<td><input type="checkbox" tabindex="-1"${checked ? " checked" : ""}></td>
      <td>${escapeHtml(hit.name)}</td>
      <td>${hit.size}</td>
      <td>${hit.overlap}</td>
      <td>${Number.isFinite(hit.fold) ? hit.fold.toFixed(1) : ""}</td>
      <td>${formatQValue(hit.q)}</td>`;
    tr.addEventListener("mousedown", (evt) => {
      evt.preventDefault();
      togglePathwayInGroup(fromGenesGroup, hit.name);
    });
    frag.appendChild(tr);
    fromGenesItems.push(tr);
  }
  fromGenesTableBody.appendChild(frag);
}

async function renderFromGenesResults() {
  fromGenesTableBody.innerHTML = "";
  fromGenesItems = [];
  fromGenesCount.textContent = "";
  fromGenesStatus.textContent = "";
  const tokens = parseGeneTokens(fromGenesList.value);
  if (!fromGenesGroup) return;
  if (tokens.length === 0) {
    fromGenesEmptyRow("Paste gene symbols or Entrez IDs to search.");
    return;
  }
  try {
    await ensureGeneMembership();
  } catch (err) {
    fromGenesStatus.textContent = `Could not load gene membership. ${err.message}`;
    fromGenesEmptyRow("Gene membership file is missing.");
    return;
  }
  const qCut = Number(fromGenesQCutoff.value);
  const cutoff = Number.isFinite(qCut) ? qCut : 0.05;
  const result = scoreFromGenes(tokens);
  const collectionLabel = collectionSelect.value || "all collections";
  const skipBit = result.skippedNoMembership
    ? ` ${result.skippedNoMembership} pathway(s) skipped (no gene membership).`
    : "";
  fromGenesStatus.textContent = `${result.recognized.length} recognized gene(s), ${result.unrecognized.length} unrecognized. Tested ${result.tested} pathway(s) in ${collectionLabel} (universe ${result.universeSize}).${skipBit}`;
  if (result.unrecognized.length && result.unrecognized.length <= 12) {
    fromGenesStatus.textContent += ` Unrecognized: ${result.unrecognized.join(", ")}.`;
  } else if (result.unrecognized.length > 12) {
    fromGenesStatus.textContent += ` Unrecognized include: ${result.unrecognized.slice(0, 8).join(", ")}…`;
  }
  if (result.tested === 0) {
    fromGenesEmptyRow("No pathways in this collection have gene membership.");
    return;
  }
  if (result.recognized.length === 0) {
    fromGenesEmptyRow("None of those genes are in the current collection universe.");
    return;
  }
  const other = namesInOtherGroups(fromGenesGroup);
  const ranked = result.rows.filter((r) => !other.has(r.name));
  const significant = ranked.filter((r) => r.q < cutoff);
  let hits = significant;
  let usedFallback = false;
  if (hits.length === 0) {
    hits = ranked.slice(0, 10);
    usedFallback = true;
    fromGenesCount.textContent = `No pathways with q < ${cutoff}. Showing top 10.`;
  } else {
    fromGenesCount.textContent =
      hits.length === 1 ? "1 pathway with q below cutoff" : `${hits.length} pathways with q below cutoff`;
  }
  const prefillKey = `${tokens.join("\n")}||${collectionSelect.value}`;
  if (fromGenesPrefillKey !== prefillKey && !usedFallback) {
    fromGenesPrefillKey = prefillKey;
    for (const hit of hits.slice(0, 3)) {
      if (!groupHasPathway(fromGenesGroup, hit.name)) {
        const entry = pathwayByName.get(hit.name);
        if (entry) fromGenesGroup.pathways.push(entry);
      }
    }
    renderChips(fromGenesGroup);
  }
  lastFromGenesHits = hits;
  renderFromGenesRows(hits, usedFallback ? "No pathways to show." : "No pathways with q below cutoff.");
}

async function openFromGenes(group) {
  if (!pathwayIndexData) return;
  closeAllGroupMenus();
  if (bulkLookupDialog.open) bulkLookupDialog.close();
  fromGenesGroup = group;
  fromGenesPrefillKey = null;
  fromGenesTitle.textContent = `Genes — ${group.name}`;
  fromGenesList.value = "";
  fromGenesQCutoff.value = "0.05";
  fromGenesStatus.textContent = "";
  fromGenesCount.textContent = "";
  await renderFromGenesResults();
  fromGenesDialog.showModal();
  fromGenesList.focus();
}

function setVisibleFromGenesSelection(checked) {
  if (!fromGenesGroup) return;
  const other = namesInOtherGroups(fromGenesGroup);
  for (const row of fromGenesItems) {
    const name = row.dataset.name;
    if (!name) continue;
    const has = groupHasPathway(fromGenesGroup, name);
    if (checked && !has) {
      const entry = pathwayByName.get(name);
      if (entry && !other.has(name)) fromGenesGroup.pathways.push(entry);
    } else if (!checked && has) {
      fromGenesGroup.pathways = fromGenesGroup.pathways.filter((p) => p.pathway_name !== name);
    }
  }
  renderChips(fromGenesGroup);
  renderFromGenesRows(lastFromGenesHits);
}

function landingGeneEmptyRow(message) {
  if (!landingGenesTableBody) return;
  const tr = document.createElement("tr");
  tr.className = "from-genes-empty";
  tr.innerHTML = `<td class="from-genes-empty" colspan="6">${escapeHtml(message)}</td>`;
  landingGenesTableBody.appendChild(tr);
}

function sortLandingGeneHits(hits) {
  const mul = landingGeneSortDir === "asc" ? 1 : -1;
  return [...hits].sort((a, b) => {
    if (landingGeneSortKey === "name") {
      return a.name.localeCompare(b.name) * mul;
    }
    const av = Number(a[landingGeneSortKey]);
    const bv = Number(b[landingGeneSortKey]);
    const aMissing = !Number.isFinite(av);
    const bMissing = !Number.isFinite(bv);
    if (aMissing && bMissing) return 0;
    if (aMissing) return 1;
    if (bMissing) return -1;
    if (av === bv) return 0;
    return (av < bv ? -1 : 1) * mul;
  });
}

function updateLandingGeneSortHeaders() {
  if (!landingGenesTable) return;
  landingGenesTable.querySelectorAll("th[data-sort]").forEach((th) => {
    if (th.dataset.sort === landingGeneSortKey) {
      th.setAttribute("aria-sort", landingGeneSortDir === "asc" ? "ascending" : "descending");
    } else {
      th.setAttribute("aria-sort", "none");
    }
  });
}

function onLandingGeneSortClick(evt) {
  const th = evt.target.closest("th[data-sort]");
  if (!th) return;
  const key = th.dataset.sort;
  if (landingGeneSortKey === key) {
    landingGeneSortDir = landingGeneSortDir === "asc" ? "desc" : "asc";
  } else {
    landingGeneSortKey = key;
    landingGeneSortDir = "asc";
  }
  updateLandingGeneSortHeaders();
  if (lastLandingGeneHits.length) renderLandingGeneRows(lastLandingGeneHits);
}

function renderLandingGeneRows(hits, fallbackNote) {
  if (!landingGenesTableBody) return;
  landingGenesTableBody.innerHTML = "";
  landingGeneItems = [];
  updateLandingGeneSortHeaders();
  if (hits.length === 0) {
    landingGeneEmptyRow(fallbackNote || "No pathways to show.");
    return;
  }
  const ordered = sortLandingGeneHits(hits);
  const frag = document.createDocumentFragment();
  for (const hit of ordered) {
    const tr = document.createElement("tr");
    tr.dataset.name = hit.name;
    const checked = landingGeneChecked.has(hit.name);
    tr.innerHTML = `<td><input type="checkbox" tabindex="-1"${checked ? " checked" : ""}></td>
      <td>${escapeHtml(hit.name)}</td>
      <td>${hit.size}</td>
      <td>${hit.overlap}</td>
      <td>${Number.isFinite(hit.fold) ? hit.fold.toFixed(1) : ""}</td>
      <td>${formatQValue(hit.q)}</td>`;
    tr.addEventListener("mousedown", (evt) => {
      evt.preventDefault();
      if (landingGeneChecked.has(hit.name)) landingGeneChecked.delete(hit.name);
      else landingGeneChecked.add(hit.name);
      const box = tr.querySelector("input[type=checkbox]");
      if (box) box.checked = landingGeneChecked.has(hit.name);
    });
    frag.appendChild(tr);
    landingGeneItems.push(tr);
  }
  landingGenesTableBody.appendChild(frag);
}

function syncLandingGeneCheckboxes() {
  for (const row of landingGeneItems) {
    const box = row.querySelector("input[type=checkbox]");
    if (box) box.checked = landingGeneChecked.has(row.dataset.name);
  }
}

async function renderLandingGenes() {
  if (!landingGenesTableBody) return;
  landingGenesTableBody.innerHTML = "";
  landingGeneItems = [];
  lastLandingGeneHits = [];
  if (landingGenesCount) landingGenesCount.textContent = "";
  if (landingGenesStatus) landingGenesStatus.textContent = "";
  const tokens = parseGeneTokens(landingGenesList ? landingGenesList.value : "");
  if (tokens.length === 0) {
    landingGeneEmptyRow("Paste gene symbols or Entrez IDs to search.");
    return;
  }
  try {
    await ensureGeneMembership();
  } catch (err) {
    if (landingGenesStatus) landingGenesStatus.textContent = `Could not load gene membership. ${err.message}`;
    landingGeneEmptyRow("Gene membership file is missing.");
    return;
  }
  const qCut = Number(landingGenesQCutoff ? landingGenesQCutoff.value : 0.05);
  const cutoff = Number.isFinite(qCut) ? qCut : 0.05;
  const result = scoreFromGenes(tokens);
  const collectionLabel = collectionSelect.value || "all collections";
  const skipBit = result.skippedNoMembership
    ? ` ${result.skippedNoMembership} pathway(s) skipped (no gene membership).`
    : "";
  if (landingGenesStatus) {
    landingGenesStatus.textContent = `${result.recognized.length} recognized gene(s), ${result.unrecognized.length} unrecognized. Tested ${result.tested} pathway(s) in ${collectionLabel} (universe ${result.universeSize}).${skipBit}`;
    if (result.unrecognized.length && result.unrecognized.length <= 12) {
      landingGenesStatus.textContent += ` Unrecognized: ${result.unrecognized.join(", ")}.`;
    } else if (result.unrecognized.length > 12) {
      landingGenesStatus.textContent += ` Unrecognized include: ${result.unrecognized.slice(0, 8).join(", ")}…`;
    }
  }
  if (result.tested === 0) {
    landingGeneEmptyRow("No pathways in this collection have gene membership.");
    return;
  }
  if (result.recognized.length === 0) {
    landingGeneEmptyRow("None of those genes are in the current collection universe.");
    return;
  }
  const group = primaryGroup();
  const other = namesInOtherGroups(group);
  const ranked = result.rows.filter((r) => !other.has(r.name));
  const significant = ranked.filter((r) => r.q < cutoff);
  let hits = significant;
  let usedFallback = false;
  if (hits.length === 0) {
    hits = ranked.slice(0, 10);
    usedFallback = true;
    if (landingGenesCount) landingGenesCount.textContent = `No pathways with q < ${cutoff}. Showing top 10.`;
  } else if (landingGenesCount) {
    landingGenesCount.textContent =
      hits.length === 1 ? "1 pathway with q below cutoff" : `${hits.length} pathways with q below cutoff`;
  }
  const visible = new Set(hits.map((h) => h.name));
  for (const name of [...landingGeneChecked]) {
    if (!visible.has(name)) landingGeneChecked.delete(name);
  }
  lastLandingGeneHits = hits;
  renderLandingGeneRows(hits, usedFallback ? "No pathways to show." : "No pathways with q below cutoff.");
}

function setVisibleLandingGeneSelection(checked) {
  for (const row of landingGeneItems) {
    const name = row.dataset.name;
    if (!name) continue;
    if (checked) landingGeneChecked.add(name);
    else landingGeneChecked.delete(name);
  }
  syncLandingGeneCheckboxes();
}

function addLandingGeneSelection() {
  const group = primaryGroup();
  const other = namesInOtherGroups(group);
  let added = 0;
  for (const name of landingGeneChecked) {
    if (groupHasPathway(group, name) || other.has(name)) continue;
    const entry = pathwayByName.get(name);
    if (!entry) continue;
    group.pathways.push(entry);
    added += 1;
  }
  renderChips(group);
  return added;
}

async function buildFromLandingGenes() {
  addLandingGeneSelection();
  if (flattenQuerySet().length === 0) {
    if (landingGenesStatus) {
      landingGenesStatus.textContent = "Select one or more pathways, then Add and build.";
    }
    return;
  }
  await onGo();
}

function landingScoreEmptyRow(message) {
  if (!landingScoresTableBody) return;
  const tr = document.createElement("tr");
  tr.className = "from-genes-empty";
  tr.innerHTML = `<td class="from-genes-empty" colspan="6">${escapeHtml(message)}</td>`;
  landingScoresTableBody.appendChild(tr);
}

function sortLandingScoreHits(hits) {
  const mul = landingScoreSortDir === "asc" ? 1 : -1;
  return [...hits].sort((a, b) => {
    if (landingScoreSortKey === "name") {
      return a.name.localeCompare(b.name) * mul;
    }
    const av = Number(a[landingScoreSortKey]);
    const bv = Number(b[landingScoreSortKey]);
    const aMissing = !Number.isFinite(av);
    const bMissing = !Number.isFinite(bv);
    if (aMissing && bMissing) return 0;
    if (aMissing) return 1;
    if (bMissing) return -1;
    if (av === bv) return 0;
    return (av < bv ? -1 : 1) * mul;
  });
}

function updateLandingScoreSortHeaders() {
  if (!landingScoresTable) return;
  landingScoresTable.querySelectorAll("th[data-sort]").forEach((th) => {
    if (th.dataset.sort === landingScoreSortKey) {
      th.setAttribute("aria-sort", landingScoreSortDir === "asc" ? "ascending" : "descending");
    } else {
      th.setAttribute("aria-sort", "none");
    }
  });
}

function onLandingScoreSortClick(evt) {
  const th = evt.target.closest("th[data-sort]");
  if (!th) return;
  const key = th.dataset.sort;
  if (landingScoreSortKey === key) {
    landingScoreSortDir = landingScoreSortDir === "asc" ? "desc" : "asc";
  } else {
    landingScoreSortKey = key;
    landingScoreSortDir = "asc";
  }
  updateLandingScoreSortHeaders();
  if (lastLandingScoreHits.length) renderLandingScoreRows(lastLandingScoreHits);
}

function renderLandingScoreRows(hits, fallbackNote) {
  if (!landingScoresTableBody) return;
  landingScoresTableBody.innerHTML = "";
  landingScoreItems = [];
  updateLandingScoreSortHeaders();
  if (hits.length === 0) {
    landingScoreEmptyRow(fallbackNote || "No pathways to show.");
    return;
  }
  const ordered = sortLandingScoreHits(hits);
  const frag = document.createDocumentFragment();
  for (const hit of ordered) {
    const tr = document.createElement("tr");
    tr.dataset.name = hit.name;
    const checked = landingScoreChecked.has(hit.name);
    tr.innerHTML = `<td><input type="checkbox" tabindex="-1"${checked ? " checked" : ""}></td>
      <td>${escapeHtml(hit.name)}</td>
      <td>${hit.n1}</td>
      <td>${formatAuc(hit.auc)}</td>
      <td>${formatZ(hit.z)}</td>
      <td>${formatQValue(hit.q)}</td>`;
    tr.addEventListener("mousedown", (evt) => {
      evt.preventDefault();
      if (landingScoreChecked.has(hit.name)) landingScoreChecked.delete(hit.name);
      else landingScoreChecked.add(hit.name);
      const box = tr.querySelector("input[type=checkbox]");
      if (box) box.checked = landingScoreChecked.has(hit.name);
    });
    frag.appendChild(tr);
    landingScoreItems.push(tr);
  }
  landingScoresTableBody.appendChild(frag);
}

function syncLandingScoreCheckboxes() {
  for (const row of landingScoreItems) {
    const box = row.querySelector("input[type=checkbox]");
    if (box) box.checked = landingScoreChecked.has(row.dataset.name);
  }
}

async function renderLandingScores() {
  if (!landingScoresTableBody) return;
  landingScoresTableBody.innerHTML = "";
  landingScoreItems = [];
  lastLandingScoreHits = [];
  if (landingScoresCount) landingScoresCount.textContent = "";
  if (landingScoresStatus) landingScoresStatus.textContent = "";
  const parsed = parseGeneScores(landingScoresList ? landingScoresList.value : "");
  if (parsed.scores.size === 0) {
    clearScoreOverlay();
    landingScoreEmptyRow("Paste a gene and a numeric score on each line, then Test pathways.");
    return;
  }
  try {
    await ensureGeneMembership();
  } catch (err) {
    if (landingScoresStatus) landingScoresStatus.textContent = `Could not load gene membership. ${err.message}`;
    landingScoreEmptyRow("Gene membership file is missing.");
    return;
  }
  const qCut = Number(landingScoresQCutoff ? landingScoresQCutoff.value : 0.05);
  const cutoff = Number.isFinite(qCut) ? qCut : 0.05;
  const result = scoreFromGeneRanks(parsed.scores);
  applyScoreOverlayRows(result.rows, {
    recognized: result.recognized.length,
    unrecognized: result.unrecognized.length,
    uploaded: result.uploaded,
    universeSize: result.universeSize,
  });
  const collectionLabel = collectionSelect.value || "all collections";
  const skipBit = result.skippedNoMembership
    ? ` ${result.skippedNoMembership} pathway(s) skipped (no gene membership).`
    : "";
  const dupeBit = parsed.nDupes ? ` Averaged ${parsed.nDupes} repeated gene(s).` : "";
  if (landingScoresStatus) {
    landingScoresStatus.textContent = `${result.recognized.length} of ${result.uploaded} gene(s) recognized and re-ranked 1…${result.universeSize}; ${result.unrecognized.length} unmatched dropped. Tested ${result.rows.length} pathway(s) in ${collectionLabel}.${skipBit}${dupeBit}`;
    if (result.unrecognized.length && result.unrecognized.length <= 12) {
      landingScoresStatus.textContent += ` Unmatched: ${result.unrecognized.join(", ")}.`;
    } else if (result.unrecognized.length > 12) {
      landingScoresStatus.textContent += ` Unmatched include: ${result.unrecognized.slice(0, 8).join(", ")}…`;
    }
  }
  if (result.tested === 0) {
    landingScoreEmptyRow("No pathways in this collection have gene membership.");
    return;
  }
  if (result.recognized.length === 0) {
    clearScoreOverlay();
    landingScoreEmptyRow("None of those genes are in the current collection universe.");
    return;
  }
  const group = primaryGroup();
  const other = namesInOtherGroups(group);
  const ranked = result.rows.filter((r) => !other.has(r.name));
  const significant = ranked.filter((r) => r.q < cutoff);
  let hits = significant;
  let usedFallback = false;
  if (hits.length === 0) {
    hits = ranked.slice(0, 10);
    usedFallback = true;
    if (landingScoresCount) landingScoresCount.textContent = `No pathways with q < ${cutoff}. Showing top 10.`;
  } else if (landingScoresCount) {
    landingScoresCount.textContent =
      hits.length === 1 ? "1 pathway with q below cutoff" : `${hits.length} pathways with q below cutoff`;
  }
  const visible = new Set(hits.map((h) => h.name));
  for (const name of [...landingScoreChecked]) {
    if (!visible.has(name)) landingScoreChecked.delete(name);
  }
  lastLandingScoreHits = hits;
  renderLandingScoreRows(hits, usedFallback ? "No pathways to show." : "No pathways with q below cutoff.");
}

function setVisibleLandingScoreSelection(checked) {
  for (const row of landingScoreItems) {
    const name = row.dataset.name;
    if (!name) continue;
    if (checked) landingScoreChecked.add(name);
    else landingScoreChecked.delete(name);
  }
  syncLandingScoreCheckboxes();
}

function addLandingScoreSelection() {
  const group = primaryGroup();
  const other = namesInOtherGroups(group);
  let added = 0;
  for (const name of landingScoreChecked) {
    if (groupHasPathway(group, name) || other.has(name)) continue;
    const entry = pathwayByName.get(name);
    if (!entry) continue;
    group.pathways.push(entry);
    added += 1;
  }
  renderChips(group);
  return added;
}

async function buildFromLandingScores() {
  addLandingScoreSelection();
  if (flattenQuerySet().length === 0) {
    if (landingScoresStatus) {
      landingScoresStatus.textContent = "Select one or more pathways, then Add and build.";
    }
    return;
  }
  await onGo();
}

async function buildFromGenesDialog() {
  if (fromGenesDialog.open) fromGenesDialog.close();
  if (flattenQuerySet().length === 0) {
    if (fromGenesStatus) fromGenesStatus.textContent = "Select one or more pathways, then Add and build.";
    return;
  }
  await onGo();
}

// ---------- Query-replication algorithm (see design doc §9's generalization) ----------
// querySet: deduped array of {id, name} - the UNION of every group's members,
// flattened. Group identity plays no role here, only in rendering (below) -
// same as the legacy app's up/down split never affected its SQL query, only
// its frontend coloring.
async function runExploreQuery(querySet, topN, corrCutOff, fdrCutOff, tissueId) {
  const queryNames = new Set(querySet.map((m) => m.name));

  // Stage 1: fetch every query member's own slice, then rank candidates
  // OUTSIDE the query set by max(abs(correlation)) across whichever members
  // they're connected to. A single-branch scan over each member's own
  // (already bidirectional) slice correctly reproduces the legacy SQL's
  // two-branch UNION...MAX(abs(correlation)) query - see
  // scripts/prepare_pcxn_dataset.py's docstring on why symmetrization makes
  // that equivalence hold.
  const failedQueryNames = [];
  const memberEdgesByName = new Map(); // name -> edges[] (successful fetches only)
  const memberFetches = querySet.map((m) =>
    fetchPathwaySlice(tissueId, m.id)
      .then((d) => ({ member: m, edges: d.edges }))
      .catch((err) => ({ member: m, error: err }))
  );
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

  const sigByName = new Map(); // pathway_b -> { name, correlation, score }
  const candidateScore = new Map(); // pathway_b name -> max abs(correlation)
  for (const edges of memberEdgesByName.values()) {
    for (const e of edges) {
      if (queryNames.has(e.pathway_b)) continue; // exclude other seeds from candidacy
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

  // Stage 2: induced subgraph among querySet ∪ neighborNames, unfiltered by
  // the cutoffs (matching the legacy app's spec). Query-query edges among
  // the seeds themselves appear automatically since both endpoints are
  // already in `allowedNames` - no special-casing needed.
  const allowedNames = new Set([...queryNames, ...neighborNames]);
  const edgeMap = new Map();
  function addEdge(aName, bName, rec) {
    const key = [aName, bName].sort().join("|");
    if (!edgeMap.has(key)) {
      edgeMap.set(key, { pathway_a: aName, pathway_b: bName, correlation: rec.correlation, [pColumn]: rec[pColumn], [fdrColumn]: rec[fdrColumn] });
    }
  }
  for (const [memberName, edges] of memberEdgesByName) {
    for (const e of edges) {
      if (allowedNames.has(e.pathway_b)) addEdge(memberName, e.pathway_b, e);
    }
  }

  const failedNames = [];
  const neighborFetches = neighborNames.map((name) => {
    const entry = pathwayByName.get(name);
    if (!entry) return Promise.resolve({ name, error: new Error("not found in pathway_index") });
    return fetchPathwaySlice(tissueId, entry.pathway_id)
      .then((d) => ({ name, edges: d.edges }))
      .catch((err) => ({ name, error: err }));
  });
  const neighborResults = await Promise.all(neighborFetches);
  for (const r of neighborResults) {
    if (r.error) {
      failedNames.push(r.name);
      continue;
    }
    for (const e of r.edges) {
      if (allowedNames.has(e.pathway_b)) addEdge(r.name, e.pathway_b, e);
    }
  }

  const seedSlices = {};
  for (const [name, edges] of memberEdgesByName) {
    seedSlices[name] = edges;
  }
  return { edges: Array.from(edgeMap.values()), neighborNames, failedQueryNames, failedNames, threshold, seedSlices };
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

function renderResultMeta(selectedCount, groupCount, neighborCount, edgeCount) {
  resultMeta.hidden = false;
  copyLinkButton.hidden = false;
  resultMeta.textContent = `${selectedCount} pathway(s) across ${groupCount} group(s) + ${neighborCount} neighbor(s), ${edgeCount} edges`;
}

function networkLegendItems() {
  const items = [];
  if (scoreOverlayActive) {
    items.push({ color: aucToColor(SCORE_AUC_LO), label: "AUC ≤ 0.25 (down)" });
    items.push({ color: aucToColor(0.5), label: "AUC 0.5" });
    items.push({ color: aucToColor(SCORE_AUC_HI), label: "AUC ≥ 0.75 (up)" });
    items.push({ color: SCORE_UNSCORED_COLOR, label: "No score" });
  }
  if (lastQuery) {
    for (const g of lastQuery.groups) {
      if (!g.pathways.length) continue;
      const name = g.name && String(g.name).trim() ? String(g.name).trim() : "Group";
      items.push({
        color: cssColor(g.color, NEIGHBOR_COLOR),
        label: scoreOverlayActive ? `${name} (outline)` : name,
      });
    }
  }
  if (!scoreOverlayActive) items.push({ color: NEIGHBOR_COLOR, label: "Neighbor" });
  const extras = activeTissueCache() && activeTissueCache().extraNames ? activeTissueCache().extraNames : [];
  if (extras.length) items.push({ color: ADDED_COLOR, label: scoreOverlayActive ? "Added (outline)" : "Added" });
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

function renderTissueTabs(tissueIds) {
  tissueTabList.innerHTML = "";
  tissueTabList.hidden = tissueIds.length === 0;
  for (const id of tissueIds) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tab tissue-tab";
    btn.setAttribute("role", "tab");
    btn.dataset.tissue = id;
    btn.textContent = id;
    const cache = tissueResults[id];
    if (cache && cache.status === "error") {
      btn.classList.add("is-error");
      btn.title = cache.errorMessage || "Failed to load this tissue";
    } else if (cache && (cache.failedQueryNames.length || cache.failedNames.length)) {
      btn.title = "Some files failed to load for this tissue";
    }
    btn.addEventListener("click", () => setActiveTissue(id));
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
  const across = isAcrossScope();
  if (tableTab) {
    tableTab.hidden = across;
    if (across && activeTab === "table") activeTab = "network";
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

function edgePairKey(a, b) {
  return [a, b].sort().join("|");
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
  entry.byTissue[tissueId] = {
    correlation: rec.correlation,
    [pColumn]: rec[pColumn],
    [fdrColumn]: rec[fdrColumn],
  };
}

function buildAcrossOverlayEdges() {
  const ids = lastQuery && Array.isArray(lastQuery.tissueIds) ? lastQuery.tissueIds : [];
  const fdrCutOff = parseFloat(pSlider.value) || 1;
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
    edges.push({
      pathway_a: rec.pathway_a,
      pathway_b: rec.pathway_b,
      correlation: best ? best.correlation : 0,
      [pColumn]: best ? best[pColumn] : null,
      [fdrColumn]: best ? best[fdrColumn] : null,
      signFlip,
      tissueCount: tissueIds.length,
      byTissue: rec.byTissue,
    });
  }
  edges.sort((a, b) => Number(b.signFlip) - Number(a.signFlip) || Math.abs(b.correlation) - Math.abs(a.correlation));
  return edges;
}

function applyAcrossScope() {
  const edges = buildAcrossOverlayEdges();
  cachedEdges = edges;
  cachedMaxAbsCorr = edges.reduce((m, e) => Math.max(m, Math.abs(e.correlation)), 0);
  if (lastQuery) {
    corrSlider.max = Math.max(1, cachedMaxAbsCorr, lastQuery.corrCutOff);
    pSlider.max = Math.max(0.05, lastQuery.fdrCutOff);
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
    cachedMaxAbsCorr = 0;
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
  cachedMaxAbsCorr = cache.maxAbsCorr;
  if (lastQuery) {
    corrSlider.max = Math.max(1, cachedMaxAbsCorr, lastQuery.corrCutOff, cache.effectiveCorr || 0);
    pSlider.max = Math.max(0.05, lastQuery.fdrCutOff);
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

// ---------- GO / Reset handlers ----------
async function onGo() {
  clearError();
  closeAllGroupMenus();
  closeTissueMenu();
  closeSeedsPanel();
  if (!pathwayIndexData) {
    showError("Pathway index is still loading.");
    return;
  }
  const querySet = flattenQuerySet();
  if (querySet.length === 0) {
    showError("Add at least one pathway to a group before running Explore.");
    return;
  }
  const tissueIds = selectedTissueIds();
  if (tissueIds.length === 0) {
    showError("Select at least one tissue before running Explore.");
    return;
  }
  const topN = Math.max(0, parseInt(topNInput.value, 10) || 0);
  const corrCutOff = parseFloat(corrCutoffInput.value) || 0;
  const fdrCutOff = parseFloat(pCutoffInput.value) || 1;

  const perTissue = querySet.length + topN;
  const totalFetches = perTissue * tissueIds.length;
  if (totalFetches > MAX_TOTAL_FETCHES) {
    showError(
      `This query would fetch ${totalFetches} files (${tissueIds.length} tissue(s) × (${querySet.length} selected pathway(s) + topN ${topN})), above the ${MAX_TOTAL_FETCHES}-file limit. Reduce the number of tissues, selected pathways, or topN.`
    );
    return;
  }

  corrManuallyAdjusted = false;
  hideThresholdBanner();
  setStatus(tissueIds.length === 1 ? "Querying…" : `Querying ${tissueIds.join(", ")}…`);
  setBusy(true);
  try {
    const settled = await Promise.all(
      tissueIds.map(async (tissueId) => {
        try {
          const result = await runExploreQuery(querySet, topN, corrCutOff, fdrCutOff, tissueId);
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
          };
        } catch (err) {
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
          };
        }
      })
    );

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
        pathways: g.pathways.map((p) => p.pathway_name),
      })),
      corrCutOff,
      fdrCutOff,
      selectedCount: querySet.length,
      groupCount: groups.length,
      tissueIds,
    };

    // Sliders default to the old app's ranges (corr 0-1, FDR 0.001-0.05); widen
    // them if this query's own cutoffs fall outside that, so .value isn't
    // silently clamped to a stricter cutoff than what was actually queried.
    const firstCache = tissueResults[firstOk];
    corrSlider.max = Math.max(1, firstCache.maxAbsCorr, corrCutOff, firstCache.effectiveCorr || 0);
    pSlider.max = Math.max(0.05, fdrCutOff);
    pSlider.value = fdrCutOff;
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
    activeTab = nextTab === "table" || nextTab === "heatmap" || nextTab === "network" ? nextTab : "network";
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
  }
}

async function onReset() {
  clearError();
  closeAllGroupMenus();
  closeTissueMenu();
  closeSeedsPanel();
  clearInterestState();
  setInterestPanelOpen(false);
  setNetworkStyle("enrichmentmap", false);
  setFullNodeNames(false);
  setNodeLabelSize("medium");
  setNodeLabelFont("sans");
  if (layoutSelect) layoutSelect.value = "fcose";
  resetGroups();
  collectionSelect.value = "";
  topNInput.value = 10;
  corrCutoffInput.value = 0.5;
  pCutoffInput.value = 0.05;
  updateLandingCollectionHint();
  lastQuery = null;
  corrManuallyAdjusted = false;
  hideThresholdBanner();
  hiddenGraphNames = new Set();
  closeGraphAddMenu();
  cachedEdges = null;
  cachedMaxAbsCorr = 0;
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

// ---------- Live re-filter sliders (no new fetch, matches old app) ----------
function updateSliderLabels() {
  corrSliderValue.textContent = Number(corrSlider.value).toFixed(2);
  pSliderValue.textContent = Number(pSlider.value).toFixed(3);
}
function onSliderChange() {
  corrManuallyAdjusted = true;
  corrCutoffInput.value = corrSlider.value;
  updateSliderLabels();
  writeUrlState();
  if (isAcrossScope()) {
    applyAcrossScope();
    return;
  }
  if (cachedEdges || acrossViewAvailable()) renderAll();
}

// ---------- Rendering ----------
function sliderPassingEdges() {
  if (!cachedEdges) return [];
  if (isAcrossScope()) return cachedEdges;
  const corrCutOff = parseFloat(corrSlider.value);
  const fdrCutOff = parseFloat(pSlider.value);
  const cache = activeTissueCache();
  const inclusive = Boolean(cache && cache.corrInclusive && !corrManuallyAdjusted);
  return cachedEdges.filter((e) => {
    const abs = Math.abs(e.correlation);
    const corrOk = inclusive ? abs + 1e-12 >= corrCutOff : abs > corrCutOff;
    return corrOk && passesFdrCutoff(e, fdrCutOff);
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
  linksDialogTitle.textContent = pathwayName;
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
          <td>${escapeHtml(link.name)}</td>
          <td><span class="graph-swatch" style="background:${cssColor(link.color, NEIGHBOR_COLOR)}"></span>${escapeHtml(link.role)}</td>
          <td class="num">${formatCorrelation(link.correlation)}</td>
          <td class="num">${formatMetric(link.p)}</td>
          <td class="num">${formatMetric(link.fdr)}</td>
        </tr>`
      )
      .join("");
    linksDialogList.innerHTML = `<table><thead><tr><th>Pathway</th><th>Role</th><th>Correlation</th><th>p-value</th><th>FDR</th></tr></thead><tbody>${body}</tbody></table>`;
  }
  linksDialog.showModal();
}

// ---------- Overlap vs co-activity scatter (per pathway as seed) ----------
let overlapDialogPathway = "";
let overlapSliceCache = new Map(); // `${tissueId}|${pathwayName}` -> edges[]
let pathwayGeneSetsCache = null;
let lastOverlapPlot = null;

function overlapPlotTissueId() {
  if (activeTissueId && activeTissueId !== ACROSS_SCOPE_ID) return activeTissueId;
  const ids = (lastQuery && lastQuery.tissueIds) || [];
  return ids.find((id) => id !== "combined") || ids[0] || null;
}

function pathwayGeneKeySet(pathwayName) {
  const set = new Set();
  for (const g of pathwayGeneRecords(pathwayName)) {
    const entrez = geneRecordEntrez(g);
    if (entrez) set.add(String(entrez));
    else {
      const symbol = geneRecordSymbol(g);
      if (symbol) set.add(symbol.toUpperCase());
    }
  }
  return set;
}

function ensurePathwayGeneSets() {
  if (pathwayGeneSetsCache) return pathwayGeneSetsCache;
  pathwayGeneSetsCache = new Map();
  const map = (geneMembership && geneMembership.pathways) || {};
  for (const name of Object.keys(map)) {
    pathwayGeneSetsCache.set(name, pathwayGeneKeySet(name));
  }
  return pathwayGeneSetsCache;
}

function overlapCoefficient(a, b) {
  if (!a || !b || !a.size || !b.size) return 0;
  let inter = 0;
  const smaller = a.size <= b.size ? a : b;
  const larger = a.size <= b.size ? b : a;
  for (const x of smaller) {
    if (larger.has(x)) inter += 1;
  }
  return inter / Math.min(a.size, b.size);
}

async function loadPathwayPartnerEdges(pathwayName, tissueId) {
  const cache = tissueResults[tissueId];
  if (cache && cache.seedSlices && Array.isArray(cache.seedSlices[pathwayName])) {
    return cache.seedSlices[pathwayName];
  }
  const key = `${tissueId}|${pathwayName}`;
  if (overlapSliceCache.has(key)) return overlapSliceCache.get(key);
  const entry = pathwayByName.get(pathwayName);
  if (!entry) throw new Error("Pathway not found in the catalog index.");
  const data = await fetchPathwaySlice(tissueId, entry.pathway_id);
  const edges = Array.isArray(data.edges) ? data.edges : [];
  overlapSliceCache.set(key, edges);
  return edges;
}

function buildOverlapScatterPoints(seedName, edges) {
  const geneSets = ensurePathwayGeneSets();
  const seedSet = geneSets.get(seedName) || pathwayGeneKeySet(seedName);
  const points = [];
  for (const e of edges || []) {
    const partner = e.pathway_b;
    if (!partner || partner === seedName) continue;
    const otherSet = geneSets.get(partner) || pathwayGeneKeySet(partner);
    const overlap = overlapCoefficient(seedSet, otherSet);
    const r = Number(e.correlation);
    if (!Number.isFinite(r)) continue;
    points.push({
      name: partner,
      label: acrossShortName(partner),
      overlap,
      r,
      seedSize: seedSet.size,
      otherSize: otherSet.size,
    });
  }
  return { points, seedSize: seedSet.size };
}

function pickOverlapHighlights(points) {
  const noOverlapStrong = points
    .filter((p) => p.overlap <= 0.02 && p.r >= 0.35)
    .sort((a, b) => b.r - a.r)
    .slice(0, 4)
    .map((p) => ({ ...p, kind: "coactivity" }));
  const heavyOverlapFlat = points
    .filter((p) => p.overlap >= 0.45 && Math.abs(p.r) <= 0.08)
    .sort((a, b) => b.overlap - a.overlap || Math.abs(a.r) - Math.abs(b.r))
    .slice(0, 3)
    .map((p) => ({ ...p, kind: "overlap" }));
  const used = new Set(noOverlapStrong.map((p) => p.name));
  for (const p of heavyOverlapFlat) {
    if (!used.has(p.name)) {
      noOverlapStrong.push(p);
      used.add(p.name);
    }
  }
  return noOverlapStrong;
}

function fitOverlapLabel(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = "…";
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = `${text.slice(0, mid).trim()}${ellipsis}`;
    if (ctx.measureText(candidate).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? `${text.slice(0, lo).trim()}${ellipsis}` : ellipsis;
}

function renderOverlapScatter(canvas, seedName, tissueId, points, highlights) {
  const cssW = 900;
  const cssH = 600;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Compact plot frame; wide side gutters keep callout names on-canvas.
  const pad = { left: 210, right: 210, top: 70, bottom: 70 };
  const plotW = cssW - pad.left - pad.right;
  const plotH = cssH - pad.top - pad.bottom;
  let minR = 0;
  let maxR = 0;
  for (const p of points) {
    minR = Math.min(minR, p.r);
    maxR = Math.max(maxR, p.r);
  }
  const yPad = Math.max(0.05, (maxR - minR) * 0.08);
  minR -= yPad;
  maxR += yPad;
  const xMax = 1;

  function xOf(overlap) {
    return pad.left + (Math.max(0, Math.min(1, overlap)) / xMax) * plotW;
  }
  function yOf(r) {
    return pad.top + ((maxR - r) / (maxR - minR || 1)) * plotH;
  }

  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, cssW, cssH);

  const shortSeed = acrossShortName(seedName);
  ctx.fillStyle = "#111";
  ctx.font = "bold 14px Arial, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`Shared genes do not predict co-activity: ${shortSeed}`, 16, 22);
  ctx.font = "12px Arial, sans-serif";
  ctx.fillStyle = "#444";
  ctx.fillText("Partners with strong co-activity often share none of its genes", 16, 40);

  ctx.strokeStyle = "#bbb";
  ctx.lineWidth = 1;
  ctx.strokeRect(pad.left + 0.5, pad.top + 0.5, plotW - 1, plotH - 1);

  const zeroY = yOf(0);
  if (zeroY >= pad.top && zeroY <= pad.top + plotH) {
    ctx.strokeStyle = "#888";
    ctx.beginPath();
    ctx.moveTo(pad.left, zeroY);
    ctx.lineTo(pad.left + plotW, zeroY);
    ctx.stroke();
  }

  ctx.fillStyle = "#444";
  ctx.font = "11px Arial, sans-serif";
  ctx.textAlign = "center";
  for (let i = 0; i <= 5; i += 1) {
    const v = i / 5;
    const x = xOf(v);
    ctx.strokeStyle = "#ddd";
    ctx.beginPath();
    ctx.moveTo(x, pad.top);
    ctx.lineTo(x, pad.top + plotH);
    ctx.stroke();
    ctx.fillStyle = "#444";
    ctx.fillText(v.toFixed(1), x, pad.top + plotH + 18);
  }
  ctx.textAlign = "right";
  const yTicks = 5;
  for (let i = 0; i <= yTicks; i += 1) {
    const r = minR + ((maxR - minR) * i) / yTicks;
    const y = yOf(r);
    ctx.strokeStyle = "#ddd";
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.stroke();
    ctx.fillStyle = "#444";
    ctx.fillText(r.toFixed(2), pad.left - 8, y + 3);
  }

  ctx.save();
  ctx.translate(28, pad.top + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.fillStyle = "#222";
  ctx.font = "12px Arial, sans-serif";
  ctx.fillText(`pathway co-activity r with ${shortSeed}`, 0, 0);
  ctx.restore();
  ctx.textAlign = "center";
  ctx.fillText("gene overlap with the seed (overlap coefficient)", pad.left + plotW / 2, cssH - 14);

  for (const p of points) {
    const x = xOf(p.overlap);
    const y = yOf(p.r);
    ctx.fillStyle = "rgba(160,160,160,0.35)";
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const hi = highlights || [];
  for (const p of hi) {
    const x = xOf(p.overlap);
    const y = yOf(p.r);
    if (p.kind === "coactivity") {
      ctx.strokeStyle = "#c0392b";
      ctx.fillStyle = "rgba(192,57,43,0.15)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.strokeStyle = "#2471a3";
      ctx.fillStyle = "rgba(36,113,163,0.15)";
      ctx.lineWidth = 1.5;
      const s = 5;
      ctx.fillRect(x - s, y - s, s * 2, s * 2);
      ctx.strokeRect(x - s, y - s, s * 2, s * 2);
    }
  }

  ctx.font = "11px Arial, sans-serif";
  const leftMax = pad.left - 18;
  const rightMax = cssW - pad.left - plotW - 18;
  const usedYs = { left: [], right: [] };
  function placeY(side, preferred) {
    const band = usedYs[side];
    let y = Math.max(pad.top + 10, Math.min(pad.top + plotH - 10, preferred));
    let guard = 0;
    while (guard < 20 && band.some((yy) => Math.abs(yy - y) < 14)) {
      y += preferred <= pad.top + plotH / 2 ? 14 : -14;
      y = Math.max(pad.top + 10, Math.min(pad.top + plotH - 10, y));
      guard += 1;
    }
    band.push(y);
    return y;
  }

  hi.forEach((p) => {
    const x = xOf(p.overlap);
    const y = yOf(p.r);
    const toRight = p.kind === "overlap" || p.overlap > 0.35;
    const maxW = toRight ? rightMax : leftMax;
    const label = fitOverlapLabel(
      ctx,
      `${p.label} (${p.r >= 0 ? "+" : ""}${p.r.toFixed(2)})`,
      maxW
    );
    const ly = placeY(toRight ? "right" : "left", y);
    const lx = toRight ? pad.left + plotW + 12 : pad.left - 12;
    const elbowX = toRight ? pad.left + plotW + 4 : pad.left - 4;
    ctx.strokeStyle = "#666";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(elbowX, ly);
    ctx.lineTo(lx, ly);
    ctx.stroke();
    ctx.fillStyle = p.kind === "coactivity" ? "#922b21" : "#1a5276";
    ctx.textAlign = toRight ? "left" : "right";
    ctx.fillText(label, lx, ly + 3);
  });

  const legendX = pad.left + 10;
  const legendY = pad.top + plotH - 54;
  ctx.fillStyle = "rgba(255,255,255,0.94)";
  ctx.fillRect(legendX - 6, legendY - 6, 208, 50);
  ctx.strokeStyle = "#ccc";
  ctx.strokeRect(legendX - 6, legendY - 6, 208, 50);
  ctx.strokeStyle = "#c0392b";
  ctx.beginPath();
  ctx.arc(legendX + 8, legendY + 10, 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#333";
  ctx.textAlign = "left";
  ctx.font = "10px Arial, sans-serif";
  ctx.fillText("strong co-activity, no shared genes", legendX + 18, legendY + 13);
  ctx.strokeStyle = "#2471a3";
  ctx.strokeRect(legendX + 3, legendY + 26, 10, 10);
  ctx.fillText("heavy gene overlap, no co-activity", legendX + 18, legendY + 35);
}

async function openOverlapScatter(pathwayName) {
  if (!overlapDialog || !overlapCanvas) return;
  overlapDialogPathway = pathwayName;
  const tissueId = overlapPlotTissueId();
  overlapDialogTitle.textContent = pathwayName;
  overlapDialogMeta.textContent = "Loading gene membership and pathway slice…";
  const ctx = overlapCanvas.getContext("2d");
  if (ctx) {
    overlapCanvas.width = 900;
    overlapCanvas.height = 600;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 900, 600);
  }
  overlapDialog.showModal();
  if (!tissueId) {
    overlapDialogMeta.textContent = "No tissue available for this plot.";
    return;
  }
  try {
    await ensureGeneMembership();
    pathwayGeneSetsCache = null;
    const edges = await loadPathwayPartnerEdges(pathwayName, tissueId);
    const { points, seedSize } = buildOverlapScatterPoints(pathwayName, edges);
    if (!points.length) {
      overlapDialogMeta.textContent = `No partner edges for ${pathwayName} in ${tissueId}.`;
      lastOverlapPlot = null;
      return;
    }
    const highlights = pickOverlapHighlights(points);
    renderOverlapScatter(overlapCanvas, pathwayName, tissueId, points, highlights);
    lastOverlapPlot = { pathwayName, tissueId, points, highlights };
    const zeroOverlap = points.filter((p) => p.overlap <= 0.02).length;
    overlapDialogMeta.textContent = `${tissueId} · seed ${seedSize} genes · ${points.length.toLocaleString()} partners · ${zeroOverlap.toLocaleString()} with overlap ≤ 0.02`;
  } catch (err) {
    lastOverlapPlot = null;
    overlapDialogMeta.textContent = `Could not build the plot. ${err.message}`;
  }
}

function saveOverlapPng() {
  if (!overlapCanvas || !overlapCanvas.width) {
    showError("No overlap plot to save.");
    return;
  }
  const seed = overlapDialogPathway || "pathway";
  const safe = String(seed).replace(/[^\w.-]+/g, "_").slice(0, 60);
  const filename = `pcxn_overlap_vs_r_${safe}_${Date.now()}.png`;
  if (typeof overlapCanvas.toBlob !== "function") {
    downloadHref(overlapCanvas.toDataURL("image/png"), filename);
    return;
  }
  overlapCanvas.toBlob((blob) => {
    if (!blob) {
      showError("Could not save the plot image.");
      return;
    }
    const url = URL.createObjectURL(blob);
    downloadHref(url, filename);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, "image/png");
}

function copyConnections(name, button) {
  const rows = connectionsFor(name);
  if (rows.length === 0) {
    showError("No connections to copy for this pathway.");
    return;
  }
  const header = ["pathway", "role", "correlation", "p_value", "fdr"];
  const lines = [
    header.join("\t"),
    ...rows.map((r) =>
      [r.name, r.role, formatCorrelation(r.correlation), formatMetric(r.p), formatMetric(r.fdr)].join("\t")
    ),
  ];
  copyText(lines.join("\n"), button, "Copy");
}

function setGraphNodeHidden(name, hidden) {
  if (hidden) hiddenGraphNames.add(name);
  else hiddenGraphNames.delete(name);
  renderAll();
}

function edgePairKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function closeGraphAddMenu() {
  graphAddMenu.hidden = true;
  graphAddMenu.innerHTML = "";
  graphAddItems = [];
  graphAddIndex = -1;
  graphAddInput.setAttribute("aria-expanded", "false");
}

function openGraphAddMenu() {
  if (!pathwayIndexData || !lastQuery) return;
  const visible = new Set(graphRosterEntries().filter((row) => !row.hidden).map((row) => row.name));
  const matches = filteredPathways(graphAddInput.value, visible).slice(0, 40);
  graphAddMenu.innerHTML = "";
  graphAddItems = [];
  graphAddIndex = -1;
  if (matches.length === 0) {
    const empty = document.createElement("li");
    empty.className = "combo-empty";
    empty.textContent = "No matching pathways";
    graphAddMenu.appendChild(empty);
  } else {
    const frag = document.createDocumentFragment();
    for (const p of matches) {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      li.dataset.name = p.pathway_name;
      li.innerHTML = `<div class="combo-option"><span class="combo-text"><span class="combo-name">${escapeHtml(
        p.pathway_name
      )}</span><span class="combo-meta">${escapeHtml(pathwayMetaLabel(p))}</span></span></div>`;
      li.addEventListener("mousedown", (evt) => {
        evt.preventDefault();
        addPathwayToGraph(p);
      });
      frag.appendChild(li);
      graphAddItems.push(li);
    }
    graphAddMenu.appendChild(frag);
  }
  graphAddMenu.hidden = false;
  graphAddInput.setAttribute("aria-expanded", "true");
}

function highlightGraphAddItem() {
  graphAddItems.forEach((item, i) => {
    item.setAttribute("aria-selected", i === graphAddIndex ? "true" : "false");
  });
  const current = graphAddItems[graphAddIndex];
  if (current) current.scrollIntoView({ block: "nearest" });
}

async function addPathwayToGraph(entry) {
  if (!entry || !activeTissueId || !lastQuery) return;
  const name = entry.pathway_name;
  hiddenGraphNames.delete(name);
  const cache = activeTissueCache();
  const roster = new Set(graphRosterEntries().map((row) => row.name));
  if (roster.has(name)) {
    graphAddInput.value = "";
    closeGraphAddMenu();
    renderAll();
    return;
  }
  graphAddButton.disabled = true;
  try {
    const data = await fetchPathwaySlice(activeTissueId, entry.pathway_id);
    const existing = new Set(cache.edges.map((e) => edgePairKey(e.pathway_a, e.pathway_b)));
    for (const rec of data.edges || []) {
      if (!roster.has(rec.pathway_b)) continue;
      const key = edgePairKey(name, rec.pathway_b);
      if (existing.has(key)) continue;
      existing.add(key);
      cache.edges.push({
        pathway_a: name,
        pathway_b: rec.pathway_b,
        correlation: rec.correlation,
        [pColumn]: rec[pColumn],
        [fdrColumn]: rec[fdrColumn],
      });
    }
    cache.extraNames = cache.extraNames || [];
    if (!cache.extraNames.includes(name)) cache.extraNames.push(name);
    cache.maxAbsCorr = cache.edges.reduce((m, e) => Math.max(m, Math.abs(e.correlation)), 0);
    cachedEdges = cache.edges;
    cachedMaxAbsCorr = cache.maxAbsCorr;
    graphAddInput.value = "";
    closeGraphAddMenu();
    renderAll();
  } catch (err) {
    showError(`Could not add ${name} to the graph. ${err.message}`);
  } finally {
    graphAddButton.disabled = false;
  }
}

function submitGraphAddFromInput() {
  if (!pathwayIndexData) return;
  const visible = new Set(graphRosterEntries().filter((row) => !row.hidden).map((row) => row.name));
  const matches = filteredPathways(graphAddInput.value, visible);
  const typed = graphAddInput.value.trim().toLowerCase();
  const exact = matches.find((p) => p.pathway_name.toLowerCase() === typed);
  const pick = exact || (graphAddItems[graphAddIndex] && resolveExamplePathway(graphAddItems[graphAddIndex].dataset.name)) || matches[0];
  if (pick) addPathwayToGraph(pick);
}

function renderGraphNodeTable() {
  const rows = graphRosterEntries();
  const hiddenCount = rows.filter((row) => row.hidden).length;
  graphNodeMeta.textContent = rows.length
    ? `${rows.length - hiddenCount} of ${rows.length} shown`
    : "";
  graphShowAll.hidden = hiddenCount === 0;
  graphNodeTableBody.innerHTML = "";
  rows.forEach((row, i) => {
    const tr = document.createElement("tr");
    if (row.hidden) tr.classList.add("is-hidden");
    const id = `graph-node-${i}`;
    const hits = interestApplied ? pathwayInterestHits(row.name) : [];
    const myGenes = interestApplied
      ? hits.length
        ? `${hits.length}/${interestRecognized.length}`
        : "0"
      : "—";
    const myGenesClass = hits.length ? "graph-my-genes has-hits" : "graph-my-genes";
    const scoreRec = pathwayScoreRecord(row.name);
    const aucText = scoreRec ? formatAuc(scoreRec.auc) : "—";
    tr.dataset.pathway = row.name;
    tr.innerHTML = `<td><input id="${id}" type="checkbox"${row.hidden ? "" : " checked"} aria-label="Show ${escapeHtml(
      row.name
    )} in graph"></td>
      <td class="graph-name"><button type="button" class="pathway-link graph-select-btn">${escapeHtml(
        row.name
      )}</button></td>
      <td class="graph-role"><span class="graph-swatch" style="background:${cssColor(row.color, NEIGHBOR_COLOR)}"></span>${escapeHtml(row.role)}${
        row.collection ? ` · ${escapeHtml(row.collection)}` : ""
      }</td>
      <td class="graph-edges">${connectionsFor(row.name).length}</td>
      <td><button type="button" class="genes-view-btn">View</button></td>
      <td class="${myGenesClass}">${myGenes}</td>
      <td class="graph-edges">${aucText}</td>
      <td><button type="button" class="links-view-btn">View</button></td>
      <td><button type="button" class="overlap-view-btn">View</button></td>`;
    const box = tr.querySelector("input");
    box.addEventListener("change", () => setGraphNodeHidden(row.name, !box.checked));
    tr.querySelector(".graph-select-btn").addEventListener("click", () => selectNetworkNodeByName(row.name));
    tr.querySelector(".genes-view-btn").addEventListener("click", () => openPathwayGenes(row.name));
    tr.querySelector(".links-view-btn").addEventListener("click", () => openPathwayLinks(row.name));
    tr.querySelector(".overlap-view-btn").addEventListener("click", () => openOverlapScatter(row.name));
    graphNodeTableBody.appendChild(tr);
  });
  updateInterestStatus();
}

// Each panel is rendered independently: one panel failing (e.g. a CDN
// library that didn't load) must not prevent the others from rendering, and
// must not look like the query itself failed (see onGo, which no longer
// wraps this call in its own try/catch for exactly that reason).
function setActiveTab(tab, rerender = true) {
  if (tab === "across") {
    if (acrossViewAvailable()) {
      setActiveTissue(ACROSS_SCOPE_ID, rerender);
      activeTab = "heatmap";
    } else {
      tab = "network";
      activeTab = tab;
    }
  } else {
    if (isAcrossScope() && tab === "table") tab = "network";
    activeTab = tab;
  }
  updateViewTabsForScope();
  if (rerender && (cachedEdges || acrossViewAvailable())) renderAll();
}

function renderAll() {
  const visible = currentlyVisibleEdges();
  const acrossHeatmap = isAcrossScope() && activeTab === "heatmap";
  networkSection.hidden = activeTab !== "network";
  tableSection.hidden = activeTab !== "table" || isAcrossScope();
  heatmapSection.hidden = activeTab !== "heatmap" || isAcrossScope();
  if (acrossSection) acrossSection.hidden = !acrossHeatmap;

  const renderErrors = [];
  function tryRender(label, fn) {
    try {
      fn(visible);
    } catch (err) {
      console.error(`${label} failed to render:`, err);
      renderErrors.push(`${label} failed to render (${err.message}).`);
    }
  }
  if (activeTab === "network") {
    tryRender("Network graph", renderNetwork);
    tryRender("Pathway table", renderGraphNodeTable);
    if (isCyLive()) {
      requestAnimationFrame(() => {
        if (!isCyLive()) return;
        cy.resize();
        fitNetwork();
      });
    }
  }
  if (activeTab === "table" && !isAcrossScope()) tryRender("Network data table", renderTable);
  if (activeTab === "heatmap" && !isAcrossScope()) tryRender("Network Heatmap", renderHeatmap);
  if (acrossHeatmap) tryRender("Across tissues", renderAcrossHeatmap);
  tryRender("Legend", renderLegend);

  if (renderErrors.length > 0) {
    showError(
      renderErrors.join(" ") +
        " If this mentions a library (Cytoscape/DataTable/CanvasXpress) being undefined, its CDN script " +
        "didn't load - check your browser's console/network tab for a blocked or failed request."
    );
  }
}

function edgeColor(correlation) {
  const ratio = cachedMaxAbsCorr > 0 ? Math.min(1, Math.abs(correlation) / cachedMaxAbsCorr) : 0;
  const intensity = Math.round(80 + ratio * 175);
  return correlation >= 0 ? `rgb(${intensity},40,40)` : `rgb(40,40,${intensity})`;
}

// Query-set members use their group color; everything else is a neighbor.
function nodeColor(node) {
  if (scoreOverlayActive && !isClusterLabelNode(node)) {
    const rec = pathwayScoreRecord(node.data("fullName") || node.id());
    if (rec && Number.isFinite(rec.auc)) return aucToColor(rec.auc);
    return SCORE_UNSCORED_COLOR;
  }
  const groupColor = node.data("groupColor");
  if (groupColor) return cssColor(groupColor, NEIGHBOR_COLOR);
  if (node.data("role") === "added") return ADDED_COLOR;
  return NEIGHBOR_COLOR;
}

function nodeOverlayBorderWidth(node) {
  if (isClusterLabelNode(node)) return 0;
  if (node.hasClass("interest-hit")) return 4;
  if (scoreOverlayActive && (node.data("groupColor") || node.data("role") === "added")) return 3;
  return 0;
}

function nodeOverlayBorderColor(node) {
  if (isClusterLabelNode(node)) return "#ffffff";
  if (node.hasClass("interest-hit")) return INTEREST_RING;
  if (scoreOverlayActive) {
    const groupColor = node.data("groupColor");
    if (groupColor) return cssColor(groupColor, NEIGHBOR_COLOR);
    if (node.data("role") === "added") return ADDED_COLOR;
  }
  return "#ffffff";
}

const NODE_LABEL_MAX = 15;
const NODE_LABEL_PREFIXES = [
  [/^Pathway\./, ""],
  [/^REACTOME_/, "R_"],
  [/^BIOCARTA_/, "B_"],
  [/^WIKIPATHWAYS_/, "WP_"],
  [/^KEGG_/, "K_"],
  [/^PID_/, "P_"],
];

function isEnrichmentMapStyle() {
  return networkStyle === "enrichmentmap";
}

function isHubMapStyle() {
  return networkStyle === "hubmap";
}

function usesMapNodeStyle() {
  return isEnrichmentMapStyle() || isHubMapStyle();
}

function isClusterLabelNode(node) {
  return Boolean(node && (node.hasClass("cluster-label") || node.data("role") === "cluster-label"));
}

const CLUSTER_STOPWORDS = new Set([
  "pathway",
  "pathways",
  "signaling",
  "signalling",
  "of",
  "and",
  "in",
  "to",
  "the",
  "a",
  "an",
  "or",
  "on",
  "at",
  "by",
  "from",
  "for",
  "with",
  "via",
  "into",
  "kegg",
  "reactome",
  "pid",
  "wp",
  "biocarta",
  "wikipathways",
  "medicus",
  "reference",
]);

function clusterLabelTokens(name) {
  return String(name || "")
    .replace(/^Pathway\./, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !CLUSTER_STOPWORDS.has(t) && !/^\d+$/.test(t));
}

function clusterTitle(names) {
  const counts = new Map();
  for (const name of names) {
    for (const token of clusterLabelTokens(name)) {
      counts.set(token, (counts.get(token) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([token]) => token)
    .join(" ");
}

function applyEnrichmentMapClusterIds(cyInst) {
  if (!cyInst || cyInst.nodes().length < 3 || cyInst.edges().empty()) return;
  let clusters = [];
  try {
    clusters = cyInst.elements().markovClustering({
      inflateFactor: 3,
      attributes: [(edge) => Math.abs(edge.data("correlation")) || 0],
    });
  } catch (err) {
    console.error("Markov clustering failed:", err);
    return;
  }
  const nodeCount = cyInst.nodes().filter((n) => !isClusterLabelNode(n)).length;
  const assigned = new Set();
  const ranked = Array.from(clusters).sort((a, b) => b.length - a.length);
  let idx = 0;
  for (const cluster of ranked) {
    const members = cluster.nodes().filter((n) => !isClusterLabelNode(n) && !assigned.has(n.id()));
    if (members.length < 3) continue;
    if (members.length >= nodeCount) continue;
    const clusterId = idx;
    const label = clusterTitle(members.map((n) => n.data("fullName") || n.id())) || `cluster ${idx + 1}`;
    idx += 1;
    members.forEach((n) => {
      assigned.add(n.id());
      n.data("clusterId", clusterId);
      n.data("clusterLabel", label);
    });
  }
}

function removeHubMapClusterLabels(cyInst) {
  if (!cyInst) return;
  cyInst.nodes(".cluster-label").remove();
}

function placeHubMapClusterLabels(cyInst) {
  if (!cyInst || !isHubMapStyle()) return;
  removeHubMapClusterLabels(cyInst);
  const groups = new Map();
  cyInst.nodes().forEach((n) => {
    if (isClusterLabelNode(n)) return;
    const clusterId = n.data("clusterId");
    if (clusterId == null) return;
    if (!groups.has(clusterId)) groups.set(clusterId, []);
    groups.get(clusterId).push(n);
  });
  groups.forEach((members, clusterId) => {
    if (members.length < 3) return;
    let x = 0;
    let y = 0;
    members.forEach((n) => {
      const p = n.position();
      x += p.x;
      y += p.y;
    });
    const label = members[0].data("clusterLabel") || `cluster ${clusterId + 1}`;
    cyInst.add({
      group: "nodes",
      data: {
        id: `__cluster_label_${clusterId}`,
        label,
        fullName: label,
        role: "cluster-label",
        groupName: "Cluster",
      },
      classes: "cluster-label",
      position: { x: x / members.length, y: y / members.length },
      selectable: false,
      grabbable: false,
    });
  });
}

function afterNetworkLayout() {
  if (isHubMapStyle()) placeHubMapClusterLabels(cy);
  fitNetwork();
}

function fcoseIdealEdgeLength(edge) {
  if (!usesMapNodeStyle()) return 120;
  const sourceCluster = edge.source().data("clusterId");
  const targetCluster = edge.target().data("clusterId");
  const intra = sourceCluster != null && sourceCluster === targetCluster;
  if (isHubMapStyle()) return intra ? 40 : 180;
  return intra ? 60 : 140;
}

function updateNetworkStyleLegend() {
  if (classicLegendNote) classicLegendNote.hidden = true;
  if (emLegendNote) emLegendNote.hidden = !isEnrichmentMapStyle();
  if (hubmapLegendNote) hubmapLegendNote.hidden = !isHubMapStyle();
}

function setNetworkStyle(style, rerender = true) {
  networkStyle = style === "hubmap" ? "hubmap" : "enrichmentmap";
  document.querySelectorAll(".style-toggle").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.style === networkStyle ? "true" : "false");
  });
  updateNetworkStyleLegend();
  if (rerender && cachedEdges) renderNetwork(currentlyVisibleEdges());
}

function formatNodeLabel(name) {
  let short = String(name || "");
  for (const [pattern, repl] of NODE_LABEL_PREFIXES) {
    if (pattern.test(short)) short = short.replace(pattern, repl);
  }
  if (short.length <= NODE_LABEL_MAX) return short;
  return `${short.slice(0, NODE_LABEL_MAX - 1)}…`;
}

function nodeLabelText(name) {
  return fullNodeNames ? String(name || "") : formatNodeLabel(name);
}

const NODE_LABEL_FONT_FAMILIES = {
  sans: '"Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", Times, serif',
  mono: '"SF Mono", Consolas, Menlo, monospace',
};
const NODE_LABEL_SIZE_PX = {
  small: { classic: 9, map: 8, cluster: 10 },
  medium: { classic: 11, map: 10, cluster: 11 },
  large: { classic: 14, map: 13, cluster: 14 },
};

function nodeLabelFontFamily() {
  return NODE_LABEL_FONT_FAMILIES[nodeLabelFont] || NODE_LABEL_FONT_FAMILIES.sans;
}

function nodeLabelFontSizePx(kind) {
  const row = NODE_LABEL_SIZE_PX[nodeLabelSize] || NODE_LABEL_SIZE_PX.medium;
  return `${row[kind] || row.classic}px`;
}

function nodeLabelWrapStyle() {
  const scale = nodeLabelSize === "large" ? 1.25 : nodeLabelSize === "small" ? 0.9 : 1;
  const px = (n) => `${Math.round(n * scale)}px`;
  if (fullNodeNames) {
    return { wrap: "wrap", maxWidth: usesMapNodeStyle() ? px(140) : px(160) };
  }
  if (usesMapNodeStyle()) return { wrap: "wrap", maxWidth: px(70) };
  return { wrap: "ellipsis", maxWidth: px(80) };
}

function syncNameToggleButtons() {
  document.querySelectorAll(".name-toggle").forEach((btn) => {
    const isFull = btn.dataset.names === "full";
    btn.setAttribute("aria-pressed", isFull === fullNodeNames ? "true" : "false");
  });
}

function setFullNodeNames(on) {
  fullNodeNames = Boolean(on);
  syncNameToggleButtons();
  if (isCyLive()) {
    cy.batch(() => {
      cy.nodes().forEach((n) => {
        if (isClusterLabelNode(n)) return;
        n.data("label", nodeLabelText(n.data("fullName") || n.id()));
      });
    });
    cy.style(networkStyles());
  }
  if (isAcrossScope() && activeTab === "heatmap") renderAcrossHeatmap();
}

function syncSizeToggleButtons() {
  document.querySelectorAll(".size-toggle").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.size === nodeLabelSize ? "true" : "false");
  });
}

function syncFontToggleButtons() {
  document.querySelectorAll(".font-toggle").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.font === nodeLabelFont ? "true" : "false");
  });
}

function applyNodeLabelStyle() {
  syncSizeToggleButtons();
  syncFontToggleButtons();
  if (isCyLive()) cy.style(networkStyles());
}

function setNodeLabelSize(size) {
  nodeLabelSize = NODE_LABEL_SIZE_PX[size] ? size : "medium";
  applyNodeLabelStyle();
}

function setNodeLabelFont(font) {
  nodeLabelFont = NODE_LABEL_FONT_FAMILIES[font] ? font : "sans";
  applyNodeLabelStyle();
}

function networkLayoutOptions() {
  const name = layoutSelect.value;
  const shared = { name, fit: false, animate: false, padding: 40, stop: afterNetworkLayout };
  if (name === "fcose") {
    return {
      ...shared,
      name: typeof cytoscape !== "undefined" ? "fcose" : "cose",
      quality: "proof",
      randomize: true,
      animate: false,
      idealEdgeLength: fcoseIdealEdgeLength,
      edgeElasticity: 0.75,
      nodeRepulsion: () => 45000,
      nodeDimensionsIncludeLabels: false,
      packComponents: false,
      gravity: 0.25,
      nestingFactor: 0.1,
    };
  }
  if (name === "concentric") {
    return {
      ...shared,
      minNodeSpacing: 80,
      equidistant: true,
      spacingFactor: 1.75,
      concentric: (n) => (n.data("groupColor") ? 2 : 1),
      levelWidth: () => 1,
    };
  }
  if (name === "circle" || name === "grid") {
    return { ...shared, spacingFactor: 1.35, avoidOverlap: true };
  }
  return {
    ...shared,
    idealEdgeLength: 240,
    nodeOverlap: 60,
    nodeRepulsion: () => 20000,
    componentSpacing: 160,
    nestingFactor: 1.2,
    gravity: 0.05,
  };
}

function nodeBodySize(node) {
  if (isClusterLabelNode(node)) return 1;
  if (usesMapNodeStyle()) {
    const rec = membershipRecord(node.data("fullName") || node.id());
    const size = rec && Number(rec.size) ? rec.size : node.data("degree") || 1;
    const t = Math.min(1, Math.max(0, (Number(size) - 5) / 200));
    return 28 + t * 8;
  }
  return 6 + Math.min(8, node.data("degree") || 1);
}

function networkEdgeStyle() {
  if (scoreOverlayActive) {
    return {
      width: usesMapNodeStyle() ? 2.2 : 1.6,
      "line-color": "data(color)",
      "line-style": "data(lineStyle)",
      "line-dash-pattern": [6, 4],
      "line-opacity": usesMapNodeStyle() ? 0.45 : 0.85,
      "curve-style": "bezier",
      "control-point-step-size": 18,
    };
  }
  if (usesMapNodeStyle()) {
    return {
      width: 2.2,
      "line-color": "data(color)",
      "line-opacity": 0.35,
      "curve-style": "haystack",
      "haystack-radius": 0,
    };
  }
  return {
    width: 1.6,
    "line-color": "data(color)",
    "curve-style": "haystack",
    "haystack-radius": 0,
  };
}

function networkStyles() {
  const faded = [
    { selector: "node.faded", style: { opacity: 0.15 } },
    { selector: "edge.faded", style: { opacity: 0.1 } },
  ];
  const interest = {
    selector: "node.interest-hit",
    style: {
      "border-width": 4,
      "border-color": INTEREST_RING,
      "border-opacity": 1,
    },
  };
  const labelWrap = nodeLabelWrapStyle();
  if (usesMapNodeStyle()) {
    return [
      {
        selector: "node",
        style: {
          label: "data(label)",
          "font-size": nodeLabelFontSizePx("map"),
          "font-family": nodeLabelFontFamily(),
          width: nodeBodySize,
          height: nodeBodySize,
          "background-color": nodeColor,
          "text-wrap": labelWrap.wrap,
          "text-max-width": labelWrap.maxWidth,
          "text-valign": "bottom",
          "text-halign": "center",
          "text-margin-y": 4,
          "text-background-color": "#ffffff",
          "text-background-opacity": 0.7,
          "text-background-padding": "2px",
          "text-background-shape": "roundrectangle",
          color: "#1a1f2b",
          "border-width": nodeOverlayBorderWidth,
          "border-color": nodeOverlayBorderColor,
          "border-opacity": 1,
        },
      },
      {
        selector: "node.cluster-label",
        style: {
          shape: "round-rectangle",
          width: "label",
          height: "label",
          padding: 7,
          "background-color": "#ffffff",
          "background-opacity": 0.92,
          "border-width": 1,
          "border-color": "#6ba3c1",
          "border-opacity": 0.85,
          label: "data(label)",
          "font-size": nodeLabelFontSizePx("cluster"),
          "font-family": nodeLabelFontFamily(),
          "font-weight": 700,
          color: "#1b4d5c",
          "text-valign": "center",
          "text-halign": "center",
          "text-wrap": "wrap",
          "text-max-width": "110px",
          "text-background-opacity": 0,
          events: "no",
          "z-index": 20,
        },
      },
      {
        selector: "edge",
        style: networkEdgeStyle(),
      },
      {
        selector: "edge.discordant",
        style: {
          "line-style": "dashed",
          "line-opacity": 0.9,
        },
      },
      {
        selector: "edge.sign-flip",
        style: {
          "line-style": "dashed",
          "line-color": SIGN_FLIP_COLOR,
          width: usesMapNodeStyle() ? 3.2 : 2.6,
          "line-opacity": 0.95,
        },
      },
      interest,
      ...faded,
    ];
  }
  return [
    {
      selector: "node",
      style: {
        label: "data(label)",
        "font-size": nodeLabelFontSizePx("classic"),
        "font-family": nodeLabelFontFamily(),
        width: nodeBodySize,
        height: nodeBodySize,
        "background-color": nodeColor,
        "text-wrap": labelWrap.wrap,
        "text-max-width": labelWrap.maxWidth,
        "text-valign": "bottom",
        "text-margin-y": 6,
        color: "#1a1f2b",
        "border-width": nodeOverlayBorderWidth,
        "border-color": nodeOverlayBorderColor,
        "border-opacity": 1,
      },
    },
    interest,
    {
      selector: "edge",
      style: networkEdgeStyle(),
    },
    {
      selector: "edge.discordant",
      style: {
        "line-style": "dashed",
        "line-opacity": 0.9,
      },
    },
    {
      selector: "edge.sign-flip",
      style: {
        "line-style": "dashed",
        "line-color": SIGN_FLIP_COLOR,
        width: 2.6,
        "line-opacity": 0.95,
      },
    },
    ...faded,
  ];
}

function zoomNetwork(factor) {
  if (!isCyLive()) return;
  cy.zoom({
    level: cy.zoom() * factor,
    renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
  });
}

function isCyLive() {
  return Boolean(cy && !cy.destroyed());
}

function expandCompactPositions() {
  if (!isCyLive()) return;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  cy.nodes().forEach((n) => {
    const p = n.position();
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  });
  const span = Math.max(maxX - minX, maxY - minY, 1);
  const minSpan = Math.min(cy.width(), cy.height()) * 0.82;
  if (span >= minSpan) return;
  const scale = minSpan / span;
  const cx = (minX + maxX) / 2;
  const cy0 = (minY + maxY) / 2;
  cy.nodes().positions((n) => {
    const p = n.position();
    return { x: cx + (p.x - cx) * scale, y: cy0 + (p.y - cy0) * scale };
  });
}

function fitNetwork() {
  if (!isCyLive() || cy.nodes().empty()) return;
  if (cy.width() < 40 || cy.height() < 40) {
    requestAnimationFrame(() => {
      cy.resize();
      fitNetwork();
    });
    return;
  }
  if (layoutSelect.value === "cose" && !usesMapNodeStyle()) expandCompactPositions();
  cy.fit(undefined, 40);
  if (usesMapNodeStyle()) return;
  let maxRendered = 0;
  cy.nodes().filter((n) => !n.isParent() && !isClusterLabelNode(n)).forEach((n) => {
    maxRendered = Math.max(maxRendered, n.renderedWidth());
  });
  const cap = 16;
  if (maxRendered > cap) {
    cy.zoom({
      level: cy.zoom() * (cap / maxRendered),
      renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
    });
  }
}

function hideNodeTooltip() {
  const tip = el("cyTooltip");
  if (tip) tip.hidden = true;
}

function showNodeTooltip(node) {
  const tip = el("cyTooltip");
  if (!tip || isClusterLabelNode(node)) return;
  const fullName = node.data("fullName") || node.id();
  const groupName = node.data("groupName") || "Neighbor";
  const extra = interestOverlayLine(fullName);
  const scoreRec = pathwayScoreRecord(fullName);
  const scoreLine = scoreRec
    ? `AUC ${formatAuc(scoreRec.auc)} · z ${formatZ(scoreRec.z)} · q ${formatQValue(scoreRec.q)}`
    : "";
  tip.innerHTML = `<strong>${escapeHtml(fullName)}</strong>${escapeHtml(groupName)}${
    scoreLine ? `<span class="cy-tooltip-interest">${escapeHtml(scoreLine)}</span>` : ""
  }${
    extra ? `<span class="cy-tooltip-interest">${escapeHtml(extra)}</span>` : ""
  }`;
  const pos = node.renderedPosition();
  tip.style.left = `${Math.round(pos.x + 14)}px`;
  tip.style.top = `${Math.round(pos.y + 14)}px`;
  tip.hidden = false;
}

function markGraphTableSelection(name) {
  if (!graphNodeTableBody) return;
  graphNodeTableBody.querySelectorAll("tr").forEach((tr) => {
    tr.classList.toggle("is-selected", Boolean(name) && tr.dataset.pathway === name);
  });
}

function selectNetworkNode(node) {
  if (!isCyLive() || !node || node.empty() || isClusterLabelNode(node)) return;
  const neighborhood = node.closedNeighborhood();
  cy.elements().addClass("faded");
  neighborhood.removeClass("faded");
  const name = node.data("fullName") || node.id();
  const deg = node.data("degree");
  const entry = pathwayByName.get(name);
  const collectionInfo = entry && entry.source_db ? ` · ${sourceDbLabel(entry.source_db)}` : "";
  const interestLine = interestOverlayLine(name);
  const scoreRec = pathwayScoreRecord(name);
  const scoreLine = scoreRec
    ? ` · AUC ${formatAuc(scoreRec.auc)} · z ${formatZ(scoreRec.z)} · q ${formatQValue(scoreRec.q)}`
    : "";
  nodeInfo.innerHTML = `${escapeHtml(name)} — ${deg} connection(s) in this view${escapeHtml(
    collectionInfo
  )}${escapeHtml(scoreLine)}${interestLine ? ` · ${escapeHtml(interestLine)}` : ""} <button type="button" class="text-btn" data-action="genes">View genes</button>
    <button type="button" class="text-btn" data-action="links">View connections</button>`;
  const genesBtn = nodeInfo.querySelector('[data-action="genes"]');
  const linksBtn = nodeInfo.querySelector('[data-action="links"]');
  if (genesBtn) genesBtn.addEventListener("click", () => openPathwayGenes(name));
  if (linksBtn) linksBtn.addEventListener("click", () => openPathwayLinks(name));
  markGraphTableSelection(name);
  showNodeTooltip(node);
  try {
    cy.center(node);
  } catch {
    // Ignore if the viewport is not ready.
  }
}

function selectNetworkNodeByName(name) {
  if (!isCyLive() || !name) return;
  const node = cy.getElementById(name);
  if (!node || node.empty()) {
    showError(`${name} is not in the current network. Check the row to show it.`);
    return;
  }
  selectNetworkNode(node);
}

function applyLayout() {
  if (!isCyLive()) return;
  removeHubMapClusterLabels(cy);
  cy.layout(networkLayoutOptions()).run();
}

function renderNetwork(edges) {
  const nodeIds = new Set();
  for (const e of edges) {
    nodeIds.add(e.pathway_a);
    nodeIds.add(e.pathway_b);
  }
  const restrictToEdgeNodes = isAcrossScope() && acrossEdgeMode !== ACROSS_EDGE_ALL;
  if (restrictToEdgeNodes) {
    for (const name of queryMemberNames()) {
      if (!hiddenGraphNames.has(name)) nodeIds.add(name);
    }
  } else {
    for (const row of graphRosterEntries()) {
      if (!row.hidden) nodeIds.add(row.name);
    }
  }
  const degree = new Map();
  for (const e of edges) {
    degree.set(e.pathway_a, (degree.get(e.pathway_a) || 0) + 1);
    degree.set(e.pathway_b, (degree.get(e.pathway_b) || 0) + 1);
  }
  const groupByName = lastQuery.groupByName;
  const extraNames = new Set((activeTissueCache() && activeTissueCache().extraNames) || []);
  const nodes = Array.from(nodeIds).map((name) => {
    const entry = pathwayByName.get(name);
    const groupInfo = groupByName.get(name);
    const added = !groupInfo && extraNames.has(name);
    const interestCount = pathwayInterestHits(name).length;
    return {
      data: {
        id: name,
        fullName: name,
        label: nodeLabelText(name),
        degree: degree.get(name) || 1,
        role: groupInfo ? groupInfo.id : added ? "added" : "neighbor",
        groupName: groupInfo ? groupInfo.name : added ? "Added" : "Neighbor",
        groupColor: groupInfo ? cssColor(groupInfo.color) : added ? ADDED_COLOR : null,
        collection: entry ? pathwayMetaLabel(entry) : "",
        interestCount,
      },
      classes: interestCount ? "interest-hit" : "",
    };
  });
  const edgeEls = edges.map((e, i) => {
    const flip = Boolean(isAcrossScope() && e.signFlip);
    const lineStyle = flip ? "dashed" : edgeConcordanceStyle(e.correlation, e.pathway_a, e.pathway_b);
    const classes = [];
    if (flip) classes.push("sign-flip");
    else if (lineStyle === "dashed") classes.push("discordant");
    return {
      data: {
        id: `e${i}`,
        source: e.pathway_a,
        target: e.pathway_b,
        correlation: e.correlation,
        color: flip ? SIGN_FLIP_COLOR : edgeColor(e.correlation),
        lineStyle,
        signFlip: flip,
        tissueSummary: flip || (e.byTissue && isAcrossScope()) ? formatAcrossEdgeSummary(e) : "",
      },
      classes: classes.join(" "),
    };
  });

  hideNodeTooltip();
  if (cy) {
    try {
      cy.stop();
      cy.destroy();
    } catch {
      // A layout callback can fire after destroy; ignore the stale instance.
    }
    cy = null;
  }
  updateNetworkStyleLegend();
  cy = cytoscape({
    container: el("cy"),
    elements: { nodes, edges: edgeEls },
    style: networkStyles(),
    layout: { name: "preset", fit: false, animate: false },
  });
  if (usesMapNodeStyle()) applyEnrichmentMapClusterIds(cy);
  try {
    cy.layout(networkLayoutOptions()).run();
  } catch (err) {
    console.error("Layout failed, falling back to cose:", err);
    cy.layout({
      name: "cose",
      fit: false,
      animate: false,
      padding: 40,
      stop: afterNetworkLayout,
      idealEdgeLength: 240,
      nodeOverlap: 60,
      nodeRepulsion: () => 20000,
    }).run();
  }

  cy.on("tap", "node", (evt) => {
    selectNetworkNode(evt.target);
  });
  cy.on("tap", (evt) => {
    if (evt.target === cy) {
      cy.elements().removeClass("faded");
      nodeInfo.textContent = "";
      hideNodeTooltip();
      markGraphTableSelection(null);
    }
  });
  cy.on("mouseover", "node", (evt) => {
    showNodeTooltip(evt.target);
  });
  cy.on("mouseout", "node", hideNodeTooltip);
  cy.on("mouseover", "edge", (evt) => {
    if (!isAcrossScope()) return;
    const edge = evt.target;
    const summary = edge.data("tissueSummary");
    if (!summary) return;
    nodeInfo.textContent = `${edge.data("source")} — ${edge.data("target")}: ${summary}`;
  });
  cy.on("mouseout", "edge", () => {
    if (isAcrossScope()) nodeInfo.textContent = "";
  });
  cy.on("pan zoom", hideNodeTooltip);
}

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
    )}">${escapeHtml(e.pathway_a)}</button></td><td><button type="button" class="pathway-link" data-pathway="${escapeHtml(
      e.pathway_b
    )}">${escapeHtml(e.pathway_b)}</button></td><td>${formatCorrelation(
      e.correlation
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
      const swatch = 11 * scale;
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
  const header = ["pathway_a", "pathway_b", "correlation", pColumn, fdrColumn];
  const rows = edges.map((e) => [e.pathway_a, e.pathway_b, e.correlation, e[pColumn], e[fdrColumn]]);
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
  let s = String(name || "");
  s = s.replace(/^Pathway\./, "");
  s = s.replace(/^(REACTOME|BIOCARTA|WIKIPATHWAYS|PID|KEGG_MEDICUS_REFERENCE|KEGG)_/, "");
  return s.replace(/_/g, " ");
}

function acrossRowDisplay(name) {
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
  const fdrCutOff = parseFloat(pSlider.value) || 1;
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
  const labels = Array.from(new Set(edges.flatMap((e) => [e.pathway_a, e.pathway_b])));
  const corrLookup = new Map();
  for (const e of edges) {
    corrLookup.set(`${e.pathway_a}|${e.pathway_b}`, e.correlation);
    corrLookup.set(`${e.pathway_b}|${e.pathway_a}`, e.correlation);
  }
  const matrix = labels.map((a) =>
    labels.map((b) => (a === b ? 1 : corrLookup.get(`${a}|${b}`) || 0))
  );
  const cxData = {
    y: {
      vars: labels,
      smps: labels,
      data: matrix,
    },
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
  cxChart = new CanvasXpress("heatmap", cxData, {
    graphType: "Heatmap",
    heatmapIndicatorHistogram: false,
    showTransition: false,
    showToolbar: false,
    maxSmpStringLen: 200,
    maxVarStringLen: 200,
    smpTextRotate: 0,
    varTextRotate: 45,
  });
}

// ---------- Wire up events ----------
collectionSelect.addEventListener("change", () => {
  closeAllGroupMenus();
  updateLandingCollectionHint();
  if (bulkLookupDialog.open) renderBulkLookupResults();
  if (fromGenesDialog.open) {
    fromGenesPrefillKey = null;
    renderFromGenesResults();
  }
  if (startMode === "keywords") renderLandingKeywords();
  if (startMode === "genes" && landingGenesList && landingGenesList.value.trim()) renderLandingGenes();
  if (startMode === "scores" && landingScoresList && landingScoresList.value.trim()) renderLandingScores();
});
function addComparisonGroup() {
  addGroupRow(makeGroup());
  openSeedsPanel();
}
addGroupButton.addEventListener("click", addComparisonGroup);
if (compareGroupButton) {
  compareGroupButton.addEventListener("click", (evt) => {
    evt.preventDefault();
    addComparisonGroup();
  });
}
if (seedsSummary) {
  seedsSummary.addEventListener("click", (evt) => {
    evt.preventDefault();
    toggleSeedsPanel();
  });
}
topNInput.addEventListener("input", updateFetchCounter);
queryForm.addEventListener("submit", (e) => {
  e.preventDefault();
  onGo();
});
resetButton.addEventListener("click", onReset);
saveNetworkPngButton.addEventListener("click", saveNetworkPng);
if (saveNetworkCsvButton) saveNetworkCsvButton.addEventListener("click", exportCsv);
saveHeatmapPngButton.addEventListener("click", saveHeatmapPng);
if (saveAcrossPngButton) saveAcrossPngButton.addEventListener("click", saveAcrossPng);
if (exportAcrossCsvButton) exportAcrossCsvButton.addEventListener("click", exportAcrossCsv);
if (acrossKInput) {
  acrossKInput.addEventListener("change", () => {
    acrossK = clampAcrossK(acrossKInput.value);
    acrossKInput.value = String(acrossK);
    writeUrlState();
    if (isAcrossScope() && activeTab === "heatmap") renderAcrossHeatmap();
  });
}
document.querySelectorAll(".across-row-toggle").forEach((btn) => {
  btn.addEventListener("click", () => setAcrossRowMode(btn.dataset.acrossRows));
});
document.querySelectorAll(".across-edge-toggle").forEach((btn) => {
  btn.addEventListener("click", () => setAcrossEdgeMode(btn.dataset.acrossEdges));
});
exportCsvButton.addEventListener("click", exportCsv);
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
pSlider.addEventListener("input", () => {
  pCutoffInput.value = pSlider.value;
  updateSliderLabels();
  writeUrlState();
  if (isAcrossScope()) {
    applyAcrossScope();
    return;
  }
  if (cachedEdges || acrossViewAvailable()) renderAll();
});
if (thresholdBannerClose) {
  thresholdBannerClose.addEventListener("click", hideThresholdBanner);
}
layoutSelect.addEventListener("change", applyLayout);
document.querySelectorAll(".style-toggle[data-style]").forEach((btn) => {
  btn.addEventListener("click", () => setNetworkStyle(btn.dataset.style, true));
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
fitButton.addEventListener("click", fitNetwork);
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
bulkLookupTerms.addEventListener("input", renderBulkLookupResults);
document.querySelectorAll('input[name="bulkLookupMode"]').forEach((radio) => {
  radio.addEventListener("change", renderBulkLookupResults);
});
bulkLookupSelectAll.addEventListener("click", () => setVisibleBulkSelection(true));
bulkLookupClearVisible.addEventListener("click", () => setVisibleBulkSelection(false));
bulkLookupDone.addEventListener("click", () => bulkLookupDialog.close());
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
fromGenesDone.addEventListener("click", () => fromGenesDialog.close());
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
  if (seedsPanel && !seedsPanel.hidden && !document.querySelector("dialog[open]")) {
    const path = typeof evt.composedPath === "function" ? evt.composedPath() : [];
    const inPanel = seedsPanel.contains(evt.target) || path.includes(seedsPanel);
    const inSummary = seedsSummary && (seedsSummary.contains(evt.target) || path.includes(seedsSummary));
    const inCompare = compareGroupButton && (compareGroupButton.contains(evt.target) || path.includes(compareGroupButton));
    if (!inPanel && !inSummary && !inCompare) closeSeedsPanel();
  }
});
document.addEventListener("keydown", (evt) => {
  if (evt.key !== "Escape") return;
  if (document.querySelector("dialog[open]")) return;
  closeSeedsPanel();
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

if (landing) {
  landing.addEventListener("click", (evt) => {
    const tab = evt.target.closest(".landing-tab");
    if (tab && landing.contains(tab)) {
      setStartMode(tab.dataset.start, true);
      return;
    }
    const btn = evt.target.closest(".example-chip[data-pathway], .example-chip[data-pathways]");
    if (btn && landing.contains(btn)) applyExampleChip(btn);
  });
}
if (landingKeywordTerms) {
  landingKeywordTerms.addEventListener("input", renderLandingKeywords);
}
document.querySelectorAll('input[name="landingKeywordMode"]').forEach((radio) => {
  radio.addEventListener("change", renderLandingKeywords);
});
if (landingKeywordSelectAll) landingKeywordSelectAll.addEventListener("click", () => setVisibleLandingKeywordSelection(true));
if (landingKeywordClearVisible) landingKeywordClearVisible.addEventListener("click", () => setVisibleLandingKeywordSelection(false));
document.querySelectorAll(".landing-keyword-example").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!landingKeywordTerms) return;
    landingKeywordTerms.value = btn.dataset.terms || "";
    renderLandingKeywords();
    landingKeywordTerms.focus();
  });
});
if (landingGenesFind) landingGenesFind.addEventListener("click", () => renderLandingGenes());
if (landingGenesSelectAll) landingGenesSelectAll.addEventListener("click", () => setVisibleLandingGeneSelection(true));
if (landingGenesClearVisible) landingGenesClearVisible.addEventListener("click", () => setVisibleLandingGeneSelection(false));
if (landingGenesAdd) {
  landingGenesAdd.addEventListener("click", () => {
    const added = addLandingGeneSelection();
    if (added === 0 && landingGenesStatus) {
      landingGenesStatus.textContent = landingGeneChecked.size
        ? "Those pathways are already in the query."
        : "Select one or more pathways, then Add selected.";
    }
  });
}
if (landingGenesBuild) landingGenesBuild.addEventListener("click", () => buildFromLandingGenes());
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
setHomeLink();
resetGroups();
init();
