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
function setBusy(isBusy) {
  queryBusy = isBusy;
  document.body.classList.toggle("is-query-busy", isBusy);
  goButton.disabled = isBusy || fetchWouldExceedCap();
  goButton.textContent = isBusy ? "Building…" : "Build network";
  goButton.setAttribute("aria-busy", isBusy ? "true" : "false");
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
  const next = mode === "genes" || mode === "scores" ? mode : "pathways";
  startMode = next;
  document.querySelectorAll(".landing-tab").forEach((btn) => {
    const on = btn.dataset.start === next;
    btn.setAttribute("aria-selected", on ? "true" : "false");
  });
  if (landingPanelPathways) landingPanelPathways.hidden = next !== "pathways";
  if (landingPanelKeywords) landingPanelKeywords.hidden = true;
  if (landingPanelGenes) landingPanelGenes.hidden = next !== "genes";
  if (landingPanelScores) landingPanelScores.hidden = next !== "scores";
  if (next === "pathways") openLandingPathwayMenu();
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
  const showing = results && !results.hidden;
  landing.hidden = showing;
  if (exploreIntro) exploreIntro.hidden = showing;
  if (exploreHeading) exploreHeading.hidden = showing;
  if (queryForm) queryForm.hidden = false;
  const mainEl = document.querySelector("main");
  mainEl.classList.toggle("landing-only", !showing);
  mainEl.classList.toggle("has-results", showing);
  mainEl.classList.remove("query-dock-bottom");
  renderLandingSeedChips();
  if (!showing && startMode === "pathways") openLandingPathwayMenu();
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
    label.textContent = pathwayLabel(pathway);
    label.title = pathway.pathway_name;
    chip.appendChild(label);
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "chip-remove";
    removeBtn.setAttribute("aria-label", `Remove ${pathwayLabel(pathway)}`);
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
