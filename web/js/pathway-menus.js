"use strict";
/* Per-group pathway comboboxes and bulk pathway/keyword lookup. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

// ---------- Per-group combobox (generalizes what used to be one global combobox) ----------
function openPathwayMenu(cb, group, options = {}) {
  if (!pathwayIndexData || !cb) return;
  const persist = Boolean(options.persist);
  const limit = persist ? 400 : 80;
  const excluded = namesInOtherGroups(group);
  const selected = new Set(group.pathways.map((p) => p.pathway_name));
  const matches = filteredPathways(cb.inputEl.value, excluded);
  const shown = matches.slice(0, limit);
  cb.menuEl.innerHTML = "";
  cb.items = [];
  cb.index = -1;
  if (landingKeywordCount && persist) {
    landingKeywordCount.textContent =
      matches.length === 0
        ? "No matching pathways"
        : matches.length === 1
          ? "1 matching pathway"
          : `${matches.length} matching pathway${matches.length > limit ? ` (showing ${limit})` : "s"}`;
  }
  if (matches.length === 0) {
    const empty = document.createElement("li");
    empty.className = "combo-empty";
    empty.textContent = persist ? "No matching pathways. Try a different keyword." : "No matching pathways";
    cb.menuEl.appendChild(empty);
  } else {
    const frag = document.createDocumentFragment();
    for (const p of shown) {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      li.dataset.name = p.pathway_name;
      const checked = selected.has(p.pathway_name);
      li.innerHTML = `<div class="combo-option"><input type="checkbox" tabindex="-1"${
        checked ? " checked" : ""
      }><span class="combo-text"><span class="combo-name">${escapeHtml(pathwayLabel(p))}</span><span class="combo-meta">${escapeHtml(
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
  // Landing picker stays open for multi-select; group comboboxes still close.
}

function closeAllGroupMenus() {
  for (const g of groups) closeGroupMenu(g);
  closeLandingPathwayMenu();
}

function openLandingPathwayMenu() {
  openPathwayMenu(landingPathwayCb, primaryGroup(), { persist: true });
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
    const name = pathwaySearchText(p);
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
  openLandingPathwayMenu();
}

function setVisibleLandingKeywordSelection(checked) {
  const group = primaryGroup();
  const other = namesInOtherGroups(group);
  const items = landingPathwayCb && landingPathwayCb.items ? landingPathwayCb.items : [];
  for (const li of items) {
    const name = li.dataset.name;
    if (!name) continue;
    const has = groupHasPathway(group, name);
    if (checked && !has) {
      const entry = pathwayByName.get(name);
      if (entry && !other.has(name)) group.pathways.push(entry);
    } else if (!checked && has) {
      group.pathways = group.pathways.filter((p) => p.pathway_name !== name);
    }
  }
  renderChips(group);
  openLandingPathwayMenu();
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
    }><span class="combo-text"><span class="combo-name">${escapeHtml(pathwayLabel(p))}</span><span class="combo-meta">${escapeHtml(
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
  bulkLookupTitle.textContent = `By Pathway Keywords — ${group.name}`;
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
