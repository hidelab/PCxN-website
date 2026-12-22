"use strict";
/* Modules panel beside the network (part of the PCxN Explore app; classic script, shares the global scope - see
 * index.html for load order). Lists the current clusters (hierarchical cut: C1, C2, ...; stable modules: M1, M2,
 * ...) with size, seeds and source mix; clicking one fades the rest of the network and shows its members and most
 * recurring genes. A Genes tab lists genes of interest (or the most recurring genes) and the module each mostly
 * falls in. Everything is recomputed from currentlyVisibleEdges(), so it follows the sliders and hidden nodes.
 */

const MODULES_PANEL_TOP_GENES = 10; // genes listed for a selected module
const MODULES_PANEL_GENE_ROWS = 30; // rows in the Genes tab when no genes of interest are applied

let modulesPanelTab = "modules"; // modules | genes
let selectedModuleId = null; // cluster id (0-based) of the selected module, or null
let selectedPanelGene = null; // gene symbol highlighted from the Genes tab, or null
let moduleMinSize = 2;
let modulesPanelData = null; // last computed panel data (see computeModulesPanelData)

function modulePrefix(clustering) {
  return clustering && clustering.method === "leiden" ? "M" : "C";
}

function moduleDisplayName(clustering, id) {
  return `${modulePrefix(clustering)}${id + 1}`;
}

// Reuse the clustering the network just computed when it covers the same pathways; otherwise compute it.
function panelClustering(edges) {
  const names = new Set(edges.flatMap((e) => [e.pathway_a, e.pathway_b]));
  const c = lastPathwayClustering;
  if (
    c &&
    c.mode === clusterWeightMode &&
    (c.method || "dendrogram") === clusterMethod &&
    c.edgeCount === edges.length &&
    c.labels.length === names.size &&
    c.labels.every((n) => names.has(n))
  ) {
    return c;
  }
  return ensurePathwayClustering(edges);
}

// pathway name -> module name (M1 / C1 ...) for the given visible edges; pathways in no module are absent.
function pathwayModuleNames(edges) {
  const clustering = panelClustering(edges);
  const out = new Map();
  clustering.assignment.forEach((id, name) => out.set(name, moduleDisplayName(clustering, id)));
  return out;
}

// pathway name -> its module's full description.
function pathwayModuleDescriptions(edges) {
  const clustering = panelClustering(edges);
  const out = new Map();
  for (const c of clustering.clusters) for (const name of c.members) out.set(name, c.desc || "");
  return out;
}

function sourceMixText(sourceMix) {
  const parts = Array.from(sourceMix.entries()).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  const shown = parts.slice(0, 3).map(([db, n]) => `${sourceDbLabel(db)} ${n}`);
  if (parts.length > 3) shown.push(`+${parts.length - 3} more`);
  return shown.join(" · ");
}

function computeModulesPanelData() {
  const edges = currentlyVisibleEdges();
  const clustering = panelClustering(edges);
  const seeds = queryMemberNames();
  const allNames = clustering.labels.slice();
  const modules = clustering.clusters.map((c) => {
    const members = c.members.slice().sort((a, b) => {
      const sa = seeds.has(a) ? 0 : 1;
      const sb = seeds.has(b) ? 0 : 1;
      return sa - sb || String(pathwayLabel(a)).localeCompare(String(pathwayLabel(b)));
    });
    const sourceMix = new Map();
    for (const name of members) {
      const entry = pathwayByName.get(name);
      const db = entry && entry.source_db ? entry.source_db : "other";
      sourceMix.set(db, (sourceMix.get(db) || 0) + 1);
    }
    const memberSet = new Set(members);
    let signFlips = 0;
    if (isAcrossScope()) {
      for (const e of edges) {
        if (e.signFlip && memberSet.has(e.pathway_a) && memberSet.has(e.pathway_b)) signFlips += 1;
      }
    }
    return {
      id: c.id,
      name: moduleDisplayName(clustering, c.id),
      title: c.shortDesc || clusterTitle(members),
      desc: c.desc || "",
      // description without its gene part, for the detail box (which lists genes with counts below)
      descNoGenes: c.description
        ? [c.description.tokens.length ? `Name words: ${c.description.tokens.join(", ")}` : "", c.description.across || ""]
            .filter(Boolean)
            .join("; ")
        : "",
      members,
      memberSet,
      nSeeds: members.filter((n) => seeds.has(n)).length,
      sourceMix,
      signFlips,
    };
  });
  const inModule = new Set(modules.flatMap((m) => m.members));
  const unassigned = allNames.filter((n) => !inModule.has(n));
  return { clustering, modules, unassigned, allNames, seeds, edges };
}

// gene symbol (upper-case key) -> { symbol, pathways: Set<name> }, over the given pathways. Needs gene membership.
function genePathwayIndex(names) {
  const index = new Map();
  for (const name of names) {
    for (const symbol of pathwayGeneSymbols(name)) {
      const key = symbol.toUpperCase();
      if (!index.has(key)) index.set(key, { symbol, pathways: new Set() });
      index.get(key).pathways.add(name);
    }
  }
  return index;
}

function mainModuleFor(pathways, modules) {
  let best = null;
  for (const m of modules) {
    let n = 0;
    for (const name of pathways) if (m.memberSet.has(name)) n += 1;
    if (n > 0 && (!best || n > best.n)) best = { module: m, n };
  }
  return best;
}

function geneMembershipReady() {
  if (geneMembership) return true;
  if (geneMembershipError) return false;
  ensureGeneMembership()
    .then(() => {
      // descriptions gain "recurring genes" once gene lists are loaded: recompute labels, then the panel
      lastPathwayClustering = null;
      if (isAcrossScope()) applyAcrossScope();
      else refreshNetworkFilterView();
      renderModulesPanel();
    })
    .catch(() => renderModulesPanel());
  return false;
}

function renderModulesPanel() {
  if (!modulesPanel || !modulesPanelBody) return;
  if (!lastQuery || !cachedEdges) {
    modulesPanelMeta.textContent = "";
    return;
  }
  syncClusterMethodButtons();
  let data;
  try {
    data = computeModulesPanelData();
  } catch (err) {
    console.error("Modules panel failed:", err);
    modulesPanelBody.innerHTML = `<p class="graph-node-note">Modules could not be computed (${escapeHtml(err.message)}).</p>`;
    return;
  }
  modulesPanelData = data;
  const leiden = data.clustering.method === "leiden";
  if (selectedModuleId != null && !data.modules.some((m) => m.id === selectedModuleId)) selectedModuleId = null;

  const shownModules = data.modules.filter((m) => m.members.length >= moduleMinSize);
  const hiddenCount = data.modules.length - shownModules.length;
  modulesPanelTitle.textContent = `${leiden ? "Stable modules (Leiden)" : "Hierarchical clusters"}: ${data.modules.length}${
    data.clustering.provisional ? " · updating…" : ""
  }`;
  modulesPanelMeta.textContent = `(${data.modules.length})`;
  modulesPanel.querySelectorAll(".modules-tab").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.mtab === modulesPanelTab));
    if (btn.dataset.mtab === "modules") {
      btn.textContent = leiden ? "Modules" : "Clusters";
      btn.title = leiden ? "One row per stable module" : "One row per hierarchical cluster";
    }
  });

  const notes = [];
  if (data.unassigned.length) {
    notes.push(
      `${data.unassigned.length} pathway${data.unassigned.length === 1 ? "" : "s"} ${
        leiden ? "unassigned (no stable module)" : "not in a cluster"
      }.`
    );
  }
  if (hiddenCount) notes.push(`${hiddenCount} smaller ${leiden ? "module" : "cluster"}${hiddenCount === 1 ? "" : "s"} hidden by Size ≥ ${moduleMinSize}.`);
  modulesPanelNote.textContent = notes.join(" ");

  if (modulesPanelTab === "genes") renderModulesGenesTab(data);
  else renderModulesTable(data, shownModules);
  renderModuleDetail(data);
  applyModulePanelHighlight();
}

function renderModulesTable(data, shownModules) {
  if (!data.modules.length) {
    modulesPanelBody.innerHTML = `<p class="graph-node-note">No ${
      data.clustering.method === "leiden" ? "stable modules" : "clusters"
    } in this view. Try lowering the |r| cutoff or raising Top N.</p>`;
    return;
  }
  const across = isAcrossScope();
  const rows = shownModules
    .map(
      (m) => `<tr data-module="${m.id}" class="${m.id === selectedModuleId ? "is-selected" : ""}">
        <td>${colorBy === "module" ? `<span class="legend-swatch module-swatch" style="background:${moduleColor(m.id)}"></span>` : ""}<button type="button" class="pathway-link module-select-btn" data-module="${m.id}" title="Show only ${escapeHtml(
          m.name
        )} on the network">${escapeHtml(m.name)}</button>${m.desc ? ` <span class="module-title">${escapeHtml(m.desc)}</span>` : ""}</td>
        <td class="num">${m.members.length}</td>
        <td class="num">${m.nSeeds || ""}</td>
        <td class="module-sources">${escapeHtml(sourceMixText(m.sourceMix))}${
          across && m.signFlips ? `<br><span class="module-flips">${m.signFlips} sign-flip edge${m.signFlips === 1 ? "" : "s"}</span>` : ""
        }</td>
      </tr>`
    )
    .join("");
  modulesPanelBody.innerHTML = `<table class="modules-table">
    <thead><tr><th scope="col">${data.clustering.method === "leiden" ? "Module" : "Cluster"}</th><th scope="col" class="num">Pathways</th><th scope="col" class="num">Seeds</th><th scope="col">Sources</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}

function renderModulesGenesTab(data) {
  if (!geneMembershipReady()) {
    modulesPanelBody.innerHTML = geneMembershipError
      ? `<p class="graph-node-note">Gene lists could not be loaded (${escapeHtml(geneMembershipError.message)}).</p>`
      : `<p class="graph-node-note">Loading gene lists…</p>`;
    return;
  }
  const index = genePathwayIndex(data.allNames);
  let genes;
  let intro;
  if (interestApplied) {
    const keys = new Set();
    for (const name of data.allNames) for (const hit of pathwayInterestHits(name)) keys.add(String(hit.symbol).toUpperCase());
    genes = Array.from(keys)
      .map((key) => index.get(key))
      .filter(Boolean);
    intro = `Genes of interest found in this graph (${genes.length}).`;
  } else {
    genes = Array.from(index.values());
    intro = `Most recurring genes across the ${data.allNames.length} pathways in this graph. Apply genes of interest (Search genes in network) to list those instead.`;
  }
  genes.sort((a, b) => b.pathways.size - a.pathways.size || a.symbol.localeCompare(b.symbol));
  if (!interestApplied) genes = genes.slice(0, MODULES_PANEL_GENE_ROWS);
  if (!genes.length) {
    modulesPanelBody.innerHTML = `<p class="graph-node-note">${escapeHtml(intro)}</p>`;
    return;
  }
  const rows = genes
    .map((g) => {
      const main = mainModuleFor(g.pathways, data.modules);
      const mainText = main ? `${main.module.name} (${main.n}/${g.pathways.size})` : "unassigned";
      return `<tr class="${selectedPanelGene === g.symbol ? "is-selected" : ""}">
        <td><button type="button" class="pathway-link module-gene-btn" data-gene="${escapeHtml(g.symbol)}" title="Highlight pathways containing ${escapeHtml(
          g.symbol
        )}">${escapeHtml(g.symbol)}</button></td>
        <td class="num">${g.pathways.size}</td>
        <td>${main ? `<button type="button" class="text-btn module-select-btn" data-module="${main.module.id}">${escapeHtml(mainText)}</button>` : mainText}</td>
      </tr>`;
    })
    .join("");
  modulesPanelBody.innerHTML = `<p class="graph-node-note">${escapeHtml(intro)}</p>
    <table class="modules-table">
    <thead><tr><th scope="col">Gene</th><th scope="col" class="num">Pathways</th><th scope="col">Main ${
      data.clustering.method === "leiden" ? "module" : "cluster"
    }</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}

function renderModuleDetail(data) {
  if (!moduleDetail) return;
  const m = data.modules.find((x) => x.id === selectedModuleId);
  if (!m) {
    moduleDetail.hidden = true;
    moduleDetail.innerHTML = "";
    return;
  }
  moduleDetail.hidden = false;
  const memberItems = m.members
    .map(
      (name) => `<li><button type="button" class="pathway-link module-member-btn" data-pathway="${escapeHtml(name)}" title="${escapeHtml(
        name
      )}">${escapeHtml(pathwayLabel(name))}</button>${data.seeds.has(name) ? ' <span class="graph-role">seed</span>' : ""}</li>`
    )
    .join("");
  let genesHtml;
  if (geneMembershipReady()) {
    const index = genePathwayIndex(m.members);
    const top = Array.from(index.values())
      .filter((g) => g.pathways.size >= 2)
      .sort((a, b) => b.pathways.size - a.pathways.size || a.symbol.localeCompare(b.symbol))
      .slice(0, MODULES_PANEL_TOP_GENES);
    genesHtml = top.length
      ? top.map((g) => `${escapeHtml(g.symbol)} <span class="module-gene-n">(${g.pathways.size}/${m.members.length})</span>`).join(", ")
      : "No gene is shared by two or more of these pathways.";
  } else {
    genesHtml = geneMembershipError ? "Gene lists could not be loaded." : "Loading gene lists…";
  }
  moduleDetail.innerHTML = `<div class="section-head"><h4>${escapeHtml(m.name)}${
    m.title ? ` <span class="module-title">${escapeHtml(m.title)}</span>` : ""
  }</h4><button type="button" class="text-btn" id="moduleDetailClear">Show all</button></div>
    ${m.descNoGenes ? `<p class="module-desc">${escapeHtml(m.descNoGenes)}</p>` : ""}
    <p class="graph-node-note">${m.members.length} pathways${m.nSeeds ? `, ${m.nSeeds} seed${m.nSeeds === 1 ? "" : "s"}` : ""}. Most recurring genes: ${genesHtml}</p>
    <ul class="module-members">${memberItems}</ul>`;
}

// Fade everything outside the selected module (or the pathways without the selected gene).
function applyModulePanelHighlight() {
  if (!isCyLive()) return;
  if (selectedModuleId == null && !selectedPanelGene) return;
  const data = modulesPanelData;
  if (!data) return;
  let keep = null;
  if (selectedModuleId != null) {
    const m = data.modules.find((x) => x.id === selectedModuleId);
    if (m) keep = m.memberSet;
  } else if (selectedPanelGene && geneMembership) {
    const key = selectedPanelGene.toUpperCase();
    keep = new Set(data.allNames.filter((name) => pathwayGeneSymbols(name).some((s) => s.toUpperCase() === key)));
  }
  if (!keep) return;
  cy.batch(() => {
    cy.elements().addClass("faded");
    cy.nodes().forEach((n) => {
      if (keep.has(n.id())) n.removeClass("faded");
    });
    cy.edges().forEach((e) => {
      if (keep.has(e.data("source")) && keep.has(e.data("target"))) e.removeClass("faded");
    });
  });
}

function selectModule(id) {
  selectedPanelGene = null;
  selectedModuleId = selectedModuleId === id ? null : id;
  showPanelSelection();
}

// A cluster or a gene was picked: drop the pathway selection and redraw what is highlighted.
function showPanelSelection() {
  selectedGraphPathway = null;
  markGraphTableSelection(null);
  if (isCyLive()) {
    cy.elements().unselect();
    cy.elements().removeClass("faded");
  }
  renderModulesPanel();
  renderInterestResults();
  renderNodeInfo();
}

function selectPanelGene(symbol) {
  selectedModuleId = null;
  selectedPanelGene = selectedPanelGene === symbol ? null : symbol;
  showPanelSelection();
}

// Called from clearNetworkNodeSelection (canvas background click) so the panel selection clears with it.
function clearModulePanelSelection() {
  if (selectedModuleId == null && !selectedPanelGene) return;
  selectedModuleId = null;
  selectedPanelGene = null;
  if (modulesPanelData) renderModulesPanel();
  renderInterestResults();
}

// Right-hand side panel tabs: "Pathways in this graph" | "Clusters in this graph".
function setGraphSideTab(tab) {
  graphSideTab = tab === "clusters" ? "clusters" : "pathways";
  document.querySelectorAll(".graph-side-tab").forEach((btn) => {
    btn.setAttribute("aria-selected", String(btn.dataset.side === graphSideTab));
  });
  if (graphPathwaysPane) graphPathwaysPane.hidden = graphSideTab !== "pathways";
  if (modulesPanel) modulesPanel.hidden = graphSideTab !== "clusters";
  if (graphSideTab === "clusters") renderModulesPanel();
  el("downloadSideTable").textContent = graphSideTab === "clusters" ? "Download clusters" : "Download pathways";
}

function syncClusterMethodButtons() {
  document.querySelectorAll(".cluster-method-toggle").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.method === clusterMethod));
  });
}

function attachModulesPanelEvents() {
  document.querySelectorAll(".graph-side-tab").forEach((btn) => {
    btn.addEventListener("click", () => setGraphSideTab(btn.dataset.side));
  });
  document.querySelectorAll(".cluster-method-toggle").forEach((btn) => {
    btn.addEventListener("click", () => setClusterMethod(btn.dataset.method, true));
  });
  setGraphSideTab(graphSideTab);
  if (!modulesPanel) return;
  modulesPanel.querySelectorAll(".modules-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      modulesPanelTab = btn.dataset.mtab === "genes" ? "genes" : "modules";
      renderModulesPanel();
    });
  });
  if (moduleMinSizeInput) {
    moduleMinSizeInput.value = String(moduleMinSize);
    moduleMinSizeInput.addEventListener("input", () => {
      const v = Math.round(Number(moduleMinSizeInput.value));
      moduleMinSize = Number.isFinite(v) ? Math.max(1, Math.min(100, v)) : 2;
      renderModulesPanel();
    });
  }
  modulesPanel.addEventListener("click", (evt) => {
    const target = evt.target.closest("button");
    if (!target || !modulesPanel.contains(target)) return;
    if (target.classList.contains("module-select-btn")) {
      selectModule(Number(target.dataset.module));
    } else if (target.classList.contains("module-gene-btn")) {
      selectPanelGene(target.dataset.gene);
    } else if (target.classList.contains("module-member-btn")) {
      selectNetworkNodeByName(target.dataset.pathway);
    } else if (target.id === "moduleDetailClear") {
      selectModule(selectedModuleId);
    }
  });
}
