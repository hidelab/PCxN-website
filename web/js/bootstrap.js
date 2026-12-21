"use strict";
/* Catalog/background/tissue loading, pathway index, collection filter, init(). (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

// ---------- Bootstrap: load catalogs / tissues, then pathway index ----------
async function init() {
  try {
    catalogsIndexData = await fetchJSON("catalogs_index.json", { cache: "no-store" });
    legacyFlatLayout = false;
    await loadLabels(catalogsIndexData.labels || "labels.json");
    const bg = parseUrlBackground(catalogsIndexData);
    await loadBackground(bg);
  } catch (_) {
    // Legacy flat dataset (no catalogs_index.json at root).
    legacyFlatLayout = true;
    catalogsIndexData = {
      default_background: "",
      backgrounds: [{ background_id: "", tissues_index: "tissues_index.json" }],
      gene_membership: "gene_membership.json",
      labels: "labels.json",
    };
    activeBackgroundId = "";
    await loadLabels("labels.json");
    try {
      tissuesIndexData = await fetchJSON("tissues_index.json", { cache: "no-store" });
    } catch (err) {
      showError(`Could not load tissues_index.json from ${DATA_BASE_URL}. ${err.message}`);
      return;
    }
  }
  if (!tissuesIndexData || !tissuesIndexData.tissues || tissuesIndexData.tissues.length === 0) {
    showError("No tissues available for the selected background.");
    return;
  }
  renderBackgroundSelect();
  const bgSelect = el("backgroundSelect");
  if (bgSelect) bgSelect.addEventListener("change", () => { onBackgroundChange(); });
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
  return list.filter((t) => {
    const id = t.tissue_id.toLowerCase();
    const label = tissueLabel(t.tissue_id).toLowerCase();
    return id.includes(needle) || label.includes(needle);
  });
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
    const label = tissueLabel(t.tissue_id);
    li.innerHTML = `<div class="combo-option"><input type="checkbox" tabindex="-1"${
      checked ? " checked" : ""
    }><span class="combo-text"><span class="combo-name">${escapeHtml(label)}</span></span></div>`;
    li.title = t.tissue_id;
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
    pathwayIndexData = await fetchCatalogJSON(manifestEntry.pathway_index, { cache: "no-store" });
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
  setStatus("");
  if (startMode === "pathways" && landing && !landing.hidden) openLandingPathwayMenu();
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
    if (p.display_name && aliases.includes(String(p.display_name).toLowerCase())) return p;
    if (p.display_name_with_source && aliases.includes(String(p.display_name_with_source).toLowerCase())) return p;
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
    if (q && !pathwaySearchText(p).includes(q)) continue;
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
  if (!landingPathwayCb) return;
  const li = landingPathwayCb.items.find((item) => item.dataset.name === name);
  if (!li) return;
  const box = li.querySelector("input[type=checkbox]");
  if (box) box.checked = checked;
}
