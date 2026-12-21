"use strict";
/* Add-to-graph menu, graph/pathway tables, renderAll. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

function setGraphNodeHidden(name, hidden) {
  if (hidden) hiddenGraphNames.add(name);
  else hiddenGraphNames.delete(name);
  refreshNetworkFilterView();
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
        pathwayLabel(p)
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
      cache.edges.push(
        withGeneSetMetrics(
          {
            pathway_a: name,
            pathway_b: rec.pathway_b,
            correlation: rec.correlation,
            [pColumn]: rec[pColumn],
            [fdrColumn]: rec[fdrColumn],
          },
          rec
        )
      );
    }
    cache.extraNames = cache.extraNames || [];
    if (!cache.extraNames.includes(name)) cache.extraNames.push(name);
    cache.maxAbsCorr = cache.edges.reduce((m, e) => Math.max(m, Math.abs(e.correlation)), 0);
    cachedEdges = cache.edges;
    updateEdgeScaleCaches(cache.edges);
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
  const exact = matches.find(
    (p) =>
      p.pathway_name.toLowerCase() === typed ||
      (p.display_name && String(p.display_name).toLowerCase() === typed) ||
      (p.display_name_with_source && String(p.display_name_with_source).toLowerCase() === typed)
  );
  const pick = exact || (graphAddItems[graphAddIndex] && resolveExamplePathway(graphAddItems[graphAddIndex].dataset.name)) || matches[0];
  if (pick) addPathwayToGraph(pick);
}

function updateGraphEdgesSortButton() {
  const btn = el("graphSortEdgesBtn");
  if (!btn) return;
  const ind = btn.querySelector(".sort-ind");
  if (!graphNodeEdgesSort) {
    btn.setAttribute("aria-sort", "none");
    if (ind) ind.textContent = "";
    return;
  }
  btn.setAttribute("aria-sort", graphNodeEdgesSort === "asc" ? "ascending" : "descending");
  if (ind) ind.textContent = graphNodeEdgesSort === "asc" ? "↑" : "↓";
}

function toggleGraphEdgesSort() {
  if (graphNodeEdgesSort === null) graphNodeEdgesSort = "desc";
  else if (graphNodeEdgesSort === "desc") graphNodeEdgesSort = "asc";
  else graphNodeEdgesSort = null;
  renderGraphNodeTable();
}

function renderGraphNodeTable() {
  const rows = graphRosterEntries();
  if (graphNodeEdgesSort) {
    const dir = graphNodeEdgesSort === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      const da = degreeIfShown(a.name);
      const db = degreeIfShown(b.name);
      return (da - db) * dir || a.name.localeCompare(b.name);
    });
  }
  updateGraphEdgesSortButton();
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
    const interestLabel = interestApplied
      ? `Genes of Interest (${hits.length}/${interestRecognized.length})`
      : "Genes of Interest";
    const interestClass = hits.length
      ? "genes-view-btn graph-interest-genes has-hits"
      : "genes-view-btn graph-interest-genes";
    tr.dataset.pathway = row.name;
    tr.innerHTML = `<td><input id="${id}" type="checkbox"${row.hidden ? "" : " checked"} aria-label="Show ${escapeHtml(
      pathwayLabel(row.name)
    )} in graph"></td>
      <td class="graph-name"><button type="button" class="pathway-link graph-select-btn" title="${escapeHtml(
        row.name
      )}">${escapeHtml(pathwayLabel(row.name))}</button></td>
      <td class="graph-role"><span class="graph-swatch" style="background:${cssColor(row.color, NEIGHBOR_COLOR)}" title="${escapeHtml(row.role)}" aria-label="${escapeHtml(row.role)}"></span></td>
      <td class="graph-edges">${connectionsFor(row.name).length}</td>
      <td class="graph-details">
        <button type="button" class="genes-view-btn">Pathway Genes</button>
        <span class="graph-details-sep" aria-hidden="true">·</span>
        <button type="button" class="${interestClass}">${escapeHtml(interestLabel)}</button>
        <span class="graph-details-sep" aria-hidden="true">·</span>
        <button type="button" class="links-view-btn">Linked Pathways</button>
        <span class="graph-details-sep" aria-hidden="true">·</span>
        <button type="button" class="overlap-view-btn">Overlap vs r plot</button>
      </td>`;
    const box = tr.querySelector("input");
    box.addEventListener("change", () => setGraphNodeHidden(row.name, !box.checked));
    tr.querySelector(".graph-select-btn").addEventListener("click", () => selectNetworkNodeByName(row.name));
    tr.querySelector(".genes-view-btn:not(.graph-interest-genes)").addEventListener("click", () =>
      openPathwayGenes(row.name)
    );
    tr.querySelector(".graph-interest-genes").addEventListener("click", () =>
      openPathwayInterestGenes(row.name)
    );
    tr.querySelector(".links-view-btn").addEventListener("click", () => openPathwayLinks(row.name));
    tr.querySelector(".overlap-view-btn").addEventListener("click", () => openOverlapScatter(row.name));
    graphNodeTableBody.appendChild(tr);
  });
  updateInterestStatus();
  renderModulesPanel();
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
    if (isAcrossScope() && (tab === "table" || tab === "pathways")) tab = "network";
    activeTab = tab;
  }
  updateViewTabsForScope();
  if (rerender && (cachedEdges || acrossViewAvailable())) renderAll();
}

function pathwayInfoRows() {
  return graphRosterEntries()
    .filter((row) => !row.hidden)
    .map((row) => {
      const links = connectionsFor(row.name);
      const genes = pathwayGeneSymbols(row.name);
      const interestHits = interestApplied ? pathwayInterestHits(row.name).map((h) => h.symbol) : null;
      return {
        name: row.name,
        role: row.role,
        color: row.color,
        edges: links.length,
        genes,
        interestHits,
        links,
      };
    });
}

function renderPathwayInfoTable() {
  if (!pathwayInfoTable) return;
  if (pathwayInfoDataTable) {
    pathwayInfoDataTable.destroy();
    pathwayInfoDataTable = null;
  }
  const tbody = pathwayInfoTable.querySelector("tbody");
  tbody.innerHTML = "";
  const rows = pathwayInfoRows();
  for (const row of rows) {
    const tr = document.createElement("tr");
    const interestText =
      row.interestHits == null
        ? "Not specified"
        : row.interestHits.length
          ? row.interestHits.join(", ")
          : "None in this pathway";
    const genesText = row.genes.length ? row.genes.join(", ") : "—";
    const linksText = row.links.length
      ? row.links
          .map((link) => `${pathwayLabel(link.name)} (${formatCorrelation(link.correlation)})`)
          .join(", ")
      : "—";
    tr.innerHTML = `<td class="pathway-info-name" title="${escapeHtml(row.name)}">${escapeHtml(
      pathwayLabel(row.name)
    )}</td>
      <td class="pathway-info-role"><span class="graph-swatch" style="background:${cssColor(
        row.color,
        NEIGHBOR_COLOR
      )}"></span>${escapeHtml(row.role)}</td>
      <td class="pathway-info-edges">${row.edges}</td>
      <td class="pathway-info-list" title="${escapeHtml(genesText)}">${escapeHtml(genesText)}</td>
      <td class="pathway-info-list${
        row.interestHits && row.interestHits.length ? " has-hits" : ""
      }" title="${escapeHtml(interestText)}">${escapeHtml(interestText)}</td>
      <td class="pathway-info-list" title="${escapeHtml(linksText)}">${escapeHtml(linksText)}</td>`;
    tbody.appendChild(tr);
  }
  pathwayInfoDataTable = new DataTable("#pathwayInfoTable", {
    order: [[2, "desc"]],
    pageLength: 25,
  });
  if (!geneMembership) {
    ensureGeneMembership()
      .then(() => {
        if (activeTab === "pathways") renderPathwayInfoTable();
      })
      .catch(() => {});
  }
}

function exportPathwayInfoCsv() {
  const rows = pathwayInfoRows();
  if (!rows.length) {
    showError("No pathways to export.");
    return;
  }
  const header = [
    "pathway",
    "role",
    "edges",
    "pathway_genes",
    "genes_of_interest",
    "linked_pathways",
    "module",
    "module_description",
  ];
  const visibleEdges = currentlyVisibleEdges();
  const moduleOf = pathwayModuleNames(visibleEdges);
  const moduleDesc = pathwayModuleDescriptions(visibleEdges);
  const lines = [
    header.map(csvField).join(","),
    ...rows.map((row) => {
      const interest =
        row.interestHits == null
          ? "Not specified"
          : row.interestHits.length
            ? row.interestHits.join("; ")
            : "None in this pathway";
      const links = row.links
        .map((link) => `${pathwayLabel(link.name)} (${formatCorrelation(link.correlation)})`)
        .join("; ");
      return [
        pathwayLabel(row.name),
        row.role,
        row.edges,
        row.genes.join("; "),
        interest,
        links,
        moduleOf.get(row.name) || "",
        moduleDesc.get(row.name) || "",
      ]
        .map(csvField)
        .join(",");
    }),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  downloadHref(url, `pcxn_pathway_table_${Date.now()}.csv`);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function renderAll() {
  const visible = currentlyVisibleEdges();
  const acrossHeatmap = isAcrossScope() && activeTab === "heatmap";
  networkSection.hidden = activeTab !== "network";
  tableSection.hidden = activeTab !== "table" || isAcrossScope();
  heatmapSection.hidden = activeTab !== "heatmap" || isAcrossScope();
  if (pathwaysSection) pathwaysSection.hidden = activeTab !== "pathways" || isAcrossScope();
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
  if (activeTab === "pathways" && !isAcrossScope()) tryRender("Pathway table", renderPathwayInfoTable);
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
