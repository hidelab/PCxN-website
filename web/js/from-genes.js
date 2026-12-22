"use strict";
/* From-genes lookup dialog and landing gene/score tables. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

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
      <td title="${escapeHtml(hit.name)}">${escapeHtml(pathwayLabel(hit.name))}</td>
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
  fromGenesTitle.textContent = `By Genes — ${group.name}`;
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
    const checked = groupHasPathway(landingTargetGroup(), hit.name);
    tr.innerHTML = `<td><input type="checkbox" tabindex="-1"${checked ? " checked" : ""}></td>
      <td title="${escapeHtml(hit.name)}">${escapeHtml(pathwayLabel(hit.name))}</td>
      <td>${hit.size}</td>
      <td>${hit.overlap}</td>
      <td>${Number.isFinite(hit.fold) ? hit.fold.toFixed(1) : ""}</td>
      <td>${formatQValue(hit.q)}</td>`;
    tr.addEventListener("mousedown", (evt) => {
      evt.preventDefault();
      togglePathwayInGroup(landingTargetGroup(), hit.name);
      const on = groupHasPathway(landingTargetGroup(), hit.name);
      if (on) landingGeneChecked.add(hit.name);
      else landingGeneChecked.delete(hit.name);
      const box = tr.querySelector("input[type=checkbox]");
      if (box) box.checked = on;
    });
    frag.appendChild(tr);
    landingGeneItems.push(tr);
  }
  landingGenesTableBody.appendChild(frag);
}

function syncLandingGeneCheckboxes() {
  const group = landingTargetGroup();
  for (const row of landingGeneItems) {
    const box = row.querySelector("input[type=checkbox]");
    const on = groupHasPathway(group, row.dataset.name);
    if (on) landingGeneChecked.add(row.dataset.name);
    else landingGeneChecked.delete(row.dataset.name);
    if (box) box.checked = on;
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
  const group = landingTargetGroup();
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
  const group = landingTargetGroup();
  const other = namesInOtherGroups(group);
  for (const row of landingGeneItems) {
    const name = row.dataset.name;
    if (!name) continue;
    const has = groupHasPathway(group, name);
    if (checked && !has) {
      const entry = pathwayByName.get(name);
      if (entry && !other.has(name)) group.pathways.push(entry);
      landingGeneChecked.add(name);
    } else if (!checked && has) {
      group.pathways = group.pathways.filter((p) => p.pathway_name !== name);
      landingGeneChecked.delete(name);
    }
  }
  renderChips(group);
  syncLandingGeneCheckboxes();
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
      <td title="${escapeHtml(hit.name)}">${escapeHtml(pathwayLabel(hit.name))}</td>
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
