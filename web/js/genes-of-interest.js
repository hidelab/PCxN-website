"use strict";
/* Gene membership, Genes of Interest overlay, pathway gene dialogs. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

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
  renderInterestResults();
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
      node.data("label", nodeGraphLabel(name));
      if (hits.length) node.addClass("interest-hit");
      else node.removeClass("interest-hit");
    });
  });
}

function refreshInterestOverlay() {
  updateInterestStatus();
  if (cachedEdges) {
    if (activeTab === "network") renderGraphNodeTable();
    if (activeTab === "pathways" && !isAcrossScope()) renderPathwayInfoTable();
  }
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
    interestEditing = false;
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
  interestEditing = false;
  if (selectedPanelGene) clearNetworkNodeSelection();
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

function showNoGenesOfInterestDialog(pathwayName) {
  genesDialogPathway = pathwayName || "";
  genesDialogTitle.textContent = "No genes of interest specified";
  genesDialogMeta.textContent = "";
  copyPathwayGenesButton.hidden = true;
  if (copyInterestGenesButton) copyInterestGenesButton.hidden = true;
  genesDialogList.innerHTML = `<div class="genes-dialog-empty">
    <p>No genes of interest are specified for this network.</p>
    <p>To add them: click <strong>Search genes in network</strong> above the graph, paste gene symbols or Entrez IDs, then <strong>Apply</strong>. Pathways that contain those genes get a brown ring and a gene count, and this link will list the matches in the pathway.</p>
    <p><button type="button" class="text-btn" id="interestGenesOpenFromDialog">Open gene search panel</button></p>
  </div>`;
  genesDialog.showModal();
  const openBtn = el("interestGenesOpenFromDialog");
  if (openBtn) {
    openBtn.addEventListener("click", () => {
      genesDialog.close();
      setInterestPanelOpen(true);
    });
  }
}

async function openPathwayInterestGenes(pathwayName) {
  if (!interestApplied || interestRecognized.length === 0) {
    showNoGenesOfInterestDialog(pathwayName);
    return;
  }
  genesDialogPathway = pathwayName;
  genesDialogTitle.textContent = `Genes of interest · ${pathwayName}`;
  genesDialogMeta.textContent = "Loading…";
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
  const hits = pathwayInterestHits(pathwayName);
  const total = interestRecognized.length;
  if (hits.length === 0) {
    genesDialogMeta.textContent = `0 of ${total} genes of interest in this pathway`;
    genesDialogList.innerHTML = `<p class="genes-dialog-empty">None of your genes of interest are members of this pathway.</p>`;
    return;
  }
  genesDialogMeta.textContent = `${hits.length} of ${total} genes of interest in this pathway`;
  if (copyInterestGenesButton) copyInterestGenesButton.hidden = false;
  const rows = hits
    .map(
      (h) =>
        `<tr class="is-interest"><td>${escapeHtml(h.symbol)}</td><td>${escapeHtml(
          h.entrez
        )}</td><td>${escapeHtml(h.description)}</td></tr>`
    )
    .join("");
  genesDialogList.innerHTML = `<table><thead><tr><th>Symbol</th><th>Entrez</th><th>Description</th></tr></thead><tbody>${rows}</tbody></table>`;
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
