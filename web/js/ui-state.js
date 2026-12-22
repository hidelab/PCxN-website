"use strict";
/* Error/status/busy helpers and landing-vs-results mode. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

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
  const text = message || "";
  queryStatus.textContent = text;
  // Keep rebuild progress visible in the results header too — #query-status is
  // otherwise easy to miss once the form docks under an open results panel.
  if (queryBusy && text && resultMeta && results && !results.hidden) {
    resultMeta.hidden = false;
    resultMeta.textContent = text;
  }
}
let queryBusy = false;
const QUERY_LOCK_SELECTOR = "#query-form, #exploreIntro, #tissueEdit, #tissueUndo, #fromGenesDialog, #bulkLookupDialog";
function queryLockTarget(evt) {
  if (!queryBusy) return null;
  const node = evt.target;
  const start = node && node.nodeType === 1 ? node : node && node.parentElement;
  return start ? start.closest(QUERY_LOCK_SELECTOR) : null;
}
function suppressLockedQueryEvent(evt) {
  if (!queryLockTarget(evt)) return;
  evt.preventDefault();
  evt.stopPropagation();
  if (typeof evt.stopImmediatePropagation === "function") evt.stopImmediatePropagation();
}
function blurLockedQueryFocus(evt) {
  const locked = queryLockTarget(evt);
  if (!locked) return;
  const node = evt.target;
  if (node && typeof node.blur === "function") node.blur();
}
["pointerdown", "mousedown", "mouseup", "click", "dblclick", "keydown", "keyup", "keypress", "input", "change", "submit"].forEach((type) => {
  document.addEventListener(type, suppressLockedQueryEvent, true);
});
document.addEventListener("focusin", blurLockedQueryFocus, true);
function setQueryControlsLocked(locked) {
  const nodes = [
    queryForm,
    exploreIntro,
    el("tissueEdit"),
    el("tissueUndo"),
    el("fromGenesDialog"),
    el("bulkLookupDialog"),
  ];
  for (const node of nodes) {
    if (node) node.toggleAttribute("inert", locked);
  }
  if (queryForm) queryForm.setAttribute("aria-busy", locked ? "true" : "false");
  if (!locked) return;
  const genesDialog = el("fromGenesDialog");
  const bulkDialog = el("bulkLookupDialog");
  if (genesDialog && genesDialog.open) genesDialog.close();
  if (bulkDialog && bulkDialog.open) bulkDialog.close();
  if (typeof closeAllGroupMenus === "function") closeAllGroupMenus();
  if (typeof closeTissueMenu === "function") closeTissueMenu();
  if (typeof closeLandingPathwayMenu === "function") closeLandingPathwayMenu();
  const active = document.activeElement;
  if (active && typeof active.blur === "function" && active.closest(QUERY_LOCK_SELECTOR)) active.blur();
}
function setBusy(isBusy) {
  queryBusy = isBusy;
  document.body.classList.toggle("is-query-busy", isBusy);
  goButton.disabled = isBusy || fetchWouldExceedCap();
  const buildLabel = goButton.querySelector(".np-build-label");
  const buildText = isBusy ? "Building…" : "Build network";
  if (buildLabel) buildLabel.textContent = buildText;
  else goButton.textContent = buildText;
  goButton.setAttribute("aria-busy", isBusy ? "true" : "false");
  setQueryControlsLocked(isBusy);
}
let networkParamsCollapsed = false;
function syncNetworkParamsCollapse() {
  const onResults = results && !results.hidden;
  if (!onResults) networkParamsCollapsed = false;
  const collapsed = onResults && networkParamsCollapsed;
  if (queryForm) queryForm.classList.toggle("is-collapsed", collapsed);
  if (npCollapseToggle) {
    npCollapseToggle.hidden = !onResults;
    npCollapseToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
    npCollapseToggle.textContent = collapsed ? "Expand to view parameters and modify" : "Collapse";
  }
}
function setNetworkParamsCollapsed(collapsed) {
  networkParamsCollapsed = Boolean(collapsed);
  syncNetworkParamsCollapse();
}
function toggleNetworkParams() {
  setNetworkParamsCollapsed(!networkParamsCollapsed);
}
function showResults(visible) {
  results.hidden = !visible;
  networkParamsCollapsed = Boolean(visible);
  updateLandingState();
  syncNetworkParamsCollapse();
  if (typeof updateStaleResultsCue === "function") updateStaleResultsCue();
}

function primaryGroup() {
  if (groups.length === 0) addGroupRow(makeGroup());
  return groups[0];
}

function landingTargetGroup() {
  const group = groups.find((g) => g.id === activeGroupId);
  return group || primaryGroup();
}

function updateLandingTargetHint() {
  if (!landingTargetHint) return;
  const group = landingTargetGroup();
  landingTargetHint.textContent = `Adding pathways to ${group.name}. Check matches to add them to that group.`;
}

function setStartMode(mode, writeUrl) {
  const next = mode === "genes" ? "genes" : "pathways";
  startMode = next;
  if (landingPanelScores) landingPanelScores.hidden = true;
  updateLandingCollectionHint();
  updateLandingTargetHint();
  if (writeUrl) writeUrlState();
}

function updateLandingCollectionHint() {
  if (!landingCollectionHint) return;
  const label = collectionSelect.value ? sourceDbLabel(collectionSelect.value) : "All";
  landingCollectionHint.textContent =
    collectionSelect.value
      ? `Focus the box to browse ${label} pathways, or type a name to filter.`
      : "Focus the box to browse pathways, or type a name to filter. Matches use the current database/collection (All by default).";
}

function updateLandingState() {
  if (!landing) return;
  const showing = results && !results.hidden;
  landing.hidden = showing;
  if (exploreIntro) exploreIntro.hidden = showing;
  if (exploreHeading) exploreHeading.hidden = showing;
  if (queryForm) queryForm.hidden = false;
  const mainEl = document.querySelector("main");
  mainEl.classList.toggle("landing-only", !showing);
  mainEl.classList.toggle("has-results", showing);
  mainEl.classList.remove("query-dock-bottom");
  if (!showing) openSeedsPanel();
  updateLandingTargetHint();
  if (showing && landingPathwayCb) closeLandingPathwayMenu();
  if (typeof syncNetworkParamsCollapse === "function") syncNetworkParamsCollapse();
}
