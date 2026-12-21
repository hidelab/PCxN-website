"use strict";
/* PCxN Explore - static edition. The app is split across js/*.js, loaded in order by index.html.
 * dom.js: DOM element lookups and one-time header/footer link setup.
 *
 * Reads config.js's DATA_BASE_URL, then replicates the old app's two-stage
 * "getCorrelation.jsp" query as static-file fetches (see the design doc /
 * pipeline/prepare_pcxn_dataset.py for the data shape this consumes).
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
const overlapCutoffInput = el("overlapCutoffInput");
const jaccardCutoffInput = el("jaccardCutoffInput");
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
const exploreIntro = el("exploreIntro");
const exploreHeading = el("exploreHeading");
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
const landingPathwayStatus = el("landingPathwayStatus");
const landingGenesList = el("landingGenesList");
const landingGenesQCutoff = el("landingGenesQCutoff");
const landingGenesFind = el("landingGenesFind");
const landingGenesStatus = el("landingGenesStatus");
const landingGenesCount = el("landingGenesCount");
const landingGenesTable = el("landingGenesTable");
const landingGenesTableBody = landingGenesTable ? landingGenesTable.querySelector("tbody") : null;
const landingGenesSelectAll = el("landingGenesSelectAll");
const landingGenesClearVisible = el("landingGenesClearVisible");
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
const overlapSlider = el("overlapSlider");
const jaccardSlider = el("jaccardSlider");
const corrSliderValue = el("corrSliderValue");
const overlapSliderValue = el("overlapSliderValue");
const jaccardSliderValue = el("jaccardSliderValue");
const INTERNAL_FDR_CUTOFF = 0.05; // fixed statistical filter for neighbor selection; not user-facing
const networkSection = el("network-section");
const heatmapSection = el("heatmap-section");
const acrossSection = el("across-section");
const acrossKInput = el("acrossKInput");
const acrossStatus = el("acrossStatus");
const acrossTooltip = el("acrossTooltip");
const saveAcrossPngButton = el("saveAcrossPngButton");
const exportAcrossCsvButton = el("exportAcrossCsvButton");
const tableSection = el("table-section");
const pathwaysSection = el("pathways-section");
const pathwayInfoTable = el("pathwayInfoTable");
const exportPathwayInfoCsvButton = el("exportPathwayInfoCsvButton");
let pathwayInfoDataTable = null;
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
const clusterWeightSelect = el("clusterWeightSelect");
const clusterMethodSelect = el("clusterMethodSelect");
const modulesPanel = el("modulesPanel");
const graphPathwaysPane = el("graphPathwaysPane");
const modulesPanelTitle = el("modulesPanelTitle");
const modulesPanelMeta = el("modulesPanelMeta");
const modulesPanelNote = el("modulesPanelNote");
const modulesPanelBody = el("modulesPanelBody");
const moduleDetail = el("moduleDetail");
const moduleMinSizeInput = el("moduleMinSize");
const clusterLabelsToggle = el("clusterLabelsToggle");
const edgeContrastToggle = el("edgeContrastToggle");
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

{
  const backendLabel = ACTIVE_DATA_BACKEND === "parquet-api" ? "parquet-api" : "json";
  const extra = ACTIVE_DATA_BACKEND === "parquet-api" && PARQUET_API_URL
    ? ` · API ${PARQUET_API_URL}`
    : "";
  const dataBaseDisplay = el("data-base-url-display");
  if (dataBaseDisplay) {
    dataBaseDisplay.textContent = `${DATA_BASE_URL} (backend: ${backendLabel}${extra})`;
  }
}
const footerDocsLink = el("footerDocsLink");
const footerApiLink = el("footerApiLink");
const footerAboutButton = el("footerAboutButton");
const footerGithubLink = el("footerGithubLink");
const footerGithubSep = el("footerGithubSep");
if (typeof GITHUB_REPO_URL === "string" && GITHUB_REPO_URL) {
  if (githubLink) {
    githubLink.href = GITHUB_REPO_URL;
    githubLink.hidden = false;
  }
  if (footerGithubLink) {
    footerGithubLink.href = GITHUB_REPO_URL;
    footerGithubLink.hidden = false;
  }
  if (footerGithubSep) footerGithubSep.hidden = false;
}
{
  const docsUrl = typeof DOCUMENTATION_URL === "string" && DOCUMENTATION_URL
    ? DOCUMENTATION_URL
    : "documentation.html";
  if (docsLink) {
    docsLink.href = docsUrl;
    docsLink.hidden = false;
  }
  if (footerDocsLink) footerDocsLink.href = docsUrl;
}
if (apiLink) {
  apiLink.href = "api.html";
  apiLink.hidden = false;
}
if (footerApiLink) footerApiLink.href = "api.html";
