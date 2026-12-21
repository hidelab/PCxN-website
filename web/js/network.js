"use strict";
/* Cytoscape layout, interaction and rendering. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

const PACKED_LAYOUT_UNIT_PX = 70; // pixels per layout unit (1 unit = ideal edge length inside a module)

// Positions for the "Modules (packed)" layout: each cluster/module laid out on its own, modules packed side by side
// (moduleLayout in modules.js), pathways outside any module on a ring around them, seeds first.
function packedNetworkPositions() {
  const edges = currentlyVisibleEdges();
  const clustering = panelClustering(edges);
  const names = cy.nodes().filter((n) => !isClusterLabelNode(n)).map((n) => n.id());
  const shown = new Set(names);
  const groups = clustering.clusters
    .map((c) => c.members.filter((name) => shown.has(name)))
    .filter((members) => members.length);
  const grouped = new Set(groups.flat());
  const seeds = queryMemberNames();
  const unassigned = names
    .filter((name) => !grouped.has(name))
    .sort((a, b) => (seeds.has(a) ? 0 : 1) - (seeds.has(b) ? 0 : 1) || String(pathwayLabel(a)).localeCompare(String(pathwayLabel(b))));
  const weighted = [];
  for (const e of edges) {
    const w = moduleEdgeWeight(e, clusterWeightMode);
    if (w > 0) weighted.push({ a: e.pathway_a, b: e.pathway_b, w });
  }
  const pos = packedModulePositions(groups, unassigned, weighted);
  const out = new Map();
  pos.forEach((p, name) => out.set(name, { x: p.x * PACKED_LAYOUT_UNIT_PX, y: p.y * PACKED_LAYOUT_UNIT_PX }));
  return out;
}

// Marks edges between different modules with the between-modules class, only in the Modules (packed) layout.
function applyPackedEdgeClasses() {
  if (!isCyLive()) return;
  const on = Boolean(layoutSelect && layoutSelect.value === "modules");
  const assign = on ? panelClustering(currentlyVisibleEdges()).assignment : null;
  cy.batch(() => {
    cy.edges().forEach((edge) => {
      let between = false;
      if (on) {
        const a = assign.get(edge.data("source"));
        const b = assign.get(edge.data("target"));
        between = a == null || b == null || a !== b;
      }
      edge.toggleClass("between-modules", between);
    });
  });
}

function networkLayoutOptions() {
  const name = layoutSelect.value;
  const shared = { name, fit: false, animate: false, padding: 40, stop: afterNetworkLayout };
  if (name === "modules") {
    const positions = packedNetworkPositions();
    return { ...shared, name: "preset", positions: (n) => positions.get(n.id()) || { x: 0, y: 0 } };
  }
  // Spread out ("cose") is a looser fcose preset, not the old raw cose layout.
  if (name === "fcose" || name === "cose") {
    const spread = name === "cose";
    return {
      ...shared,
      name: typeof cytoscape !== "undefined" ? "fcose" : "cose",
      quality: "proof",
      randomize: true,
      animate: false,
      idealEdgeLength: fcoseIdealEdgeLength,
      edgeElasticity: spread ? 0.55 : 0.75,
      nodeRepulsion: () => (spread ? 70000 : 45000),
      nodeDimensionsIncludeLabels: false,
      packComponents: false,
      gravity: spread ? 0.12 : 0.25,
      nestingFactor: spread ? 0.05 : 0.1,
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
  return 6 + Math.min(8, node.data("degree") || 1);
}

function networkEdgeWidth(edge) {
  const j = Number(edge.data("jaccard_index"));
  const r = Math.abs(Number(edge.data("correlation")));
  const hasJ = Number.isFinite(j) && j > 0;

  if (!edgeContrastScale) {
    if (scoreOverlayActive) {
      const base = usesMapNodeStyle() ? 1.6 : 1.2;
      return hasJ ? base + Math.min(1, j) * 2.4 : base;
    }
    if (usesMapNodeStyle()) return hasJ ? 1.2 + Math.min(1, j) * 3.2 : 1.2;
    return hasJ ? 1.2 + Math.min(1, j) * 2.4 : 1.4;
  }

  let ratio = 0;
  if (cachedMaxJaccard > 1e-6 && hasJ) {
    ratio = Math.min(1, j / cachedMaxJaccard);
  } else if (cachedMaxAbsCorr > 0 && Number.isFinite(r)) {
    ratio = Math.min(1, r / cachedMaxAbsCorr);
  }
  const t = Math.pow(ratio, 0.6);
  if (scoreOverlayActive) {
    const base = usesMapNodeStyle() ? 1.8 : 1.5;
    return base + t * 4.5;
  }
  if (usesMapNodeStyle()) return 1.5 + t * 5.5;
  return 1.5 + t * 4.5;
}

function networkEdgeStyle() {
  if (scoreOverlayActive) {
    return {
      width: networkEdgeWidth,
      "line-color": "data(color)",
      "line-style": "data(lineStyle)",
      "line-dash-pattern": [6, 4],
      "line-opacity": usesMapNodeStyle() ? (edgeContrastScale ? 0.7 : 0.45) : 0.85,
      "curve-style": "bezier",
      "control-point-step-size": 18,
    };
  }
  if (usesMapNodeStyle()) {
    return {
      width: networkEdgeWidth,
      "line-color": "data(color)",
      "line-opacity": edgeContrastScale ? 0.62 : 0.35,
      "curve-style": "haystack",
      "haystack-radius": 0,
    };
  }
  return {
    width: networkEdgeWidth,
    "line-color": "data(color)",
    "line-opacity": edgeContrastScale ? 0.88 : 0.8,
    "curve-style": "haystack",
    "haystack-radius": 0,
  };
}

function networkStyles() {
  const faded = [
    // Modules (packed) layout: edges between different modules (or to a pathway in no module) are drawn faintly so
    // each module's own edges stand out. Sign-flip edges (across tissues) keep their style.
    { selector: "edge.between-modules[!signFlip]", style: { "line-opacity": 0.07 } },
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
  if (isSpreadOutLayout()) expandCompactPositions();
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
  if (!tip) return;
  if (isClusterLabelNode(node)) {
    const desc = node.data("clusterDesc");
    if (!desc) return;
    tip.innerHTML = `<strong>${escapeHtml(node.data("label") || "")}</strong>${escapeHtml(desc)}`;
    const p = node.renderedPosition();
    tip.style.left = `${Math.round(p.x + 14)}px`;
    tip.style.top = `${Math.round(p.y + 14)}px`;
    tip.hidden = false;
    return;
  }
  const fullName = node.data("fullName") || node.id();
  const groupName = node.data("groupName") || "Neighbor";
  const extra = interestOverlayLine(fullName);
  const scoreRec = pathwayScoreRecord(fullName);
  const scoreLine = scoreRec
    ? `AUC ${formatAuc(scoreRec.auc)} · z ${formatZ(scoreRec.z)} · q ${formatQValue(scoreRec.q)}`
    : "";
  tip.innerHTML = `<strong>${escapeHtml(pathwayLabel(fullName))}</strong>${escapeHtml(groupName)}${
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

function releaseNetworkGrab() {
  if (!isCyLive()) return;
  try {
    cy.elements().ungrabify();
    cy.elements().grabify();
  } catch {
    // Ignore if the instance is mid-destroy.
  }
}

function clearNetworkNodeSelection() {
  if (!isCyLive()) return;
  releaseNetworkGrab();
  cy.elements().unselect();
  cy.elements().removeClass("faded");
  nodeInfo.textContent = "";
  hideNodeTooltip();
  markGraphTableSelection(null);
  clearModulePanelSelection();
}

function selectNetworkNode(node) {
  if (!isCyLive() || !node || node.empty() || isClusterLabelNode(node)) return;
  releaseNetworkGrab();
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
  nodeInfo.innerHTML = `${escapeHtml(pathwayLabel(name))} — ${deg} connection(s) in this view${escapeHtml(
    collectionInfo
  )}${escapeHtml(scoreLine)}${interestLine ? ` · ${escapeHtml(interestLine)}` : ""} <button type="button" class="text-btn" data-action="genes">View genes</button>
    <button type="button" class="text-btn" data-action="links">View connections</button>`;
  const genesBtn = nodeInfo.querySelector('[data-action="genes"]');
  const linksBtn = nodeInfo.querySelector('[data-action="links"]');
  if (genesBtn) genesBtn.addEventListener("click", () => openPathwayGenes(name));
  if (linksBtn) linksBtn.addEventListener("click", () => openPathwayLinks(name));
  markGraphTableSelection(name);
  showNodeTooltip(node);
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

function networkEdgeElementId(pathwayA, pathwayB) {
  return `e:${edgePairKey(pathwayA, pathwayB)}`;
}

function collectNetworkNodeIds(edges) {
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
  return nodeIds;
}

function networkNodeDegreeMap(edges) {
  const degree = new Map();
  for (const e of edges) {
    degree.set(e.pathway_a, (degree.get(e.pathway_a) || 0) + 1);
    degree.set(e.pathway_b, (degree.get(e.pathway_b) || 0) + 1);
  }
  return degree;
}

function buildNetworkNodeElement(name, degreeMap) {
  const groupByName = lastQuery ? lastQuery.groupByName : new Map();
  const extraNames = new Set((activeTissueCache() && activeTissueCache().extraNames) || []);
  const entry = pathwayByName.get(name);
  const groupInfo = groupByName.get(name);
  const added = !groupInfo && extraNames.has(name);
  const interestCount = pathwayInterestHits(name).length;
  return {
    data: {
      id: name,
      fullName: name,
      label: nodeLabelText(name),
      degree: degreeMap.get(name) || 1,
      role: groupInfo ? groupInfo.id : added ? "added" : "neighbor",
      groupName: groupInfo ? groupInfo.name : added ? "Added" : "Neighbor",
      groupColor: groupInfo ? cssColor(groupInfo.color) : added ? ADDED_COLOR : null,
      collection: entry ? pathwayMetaLabel(entry) : "",
      interestCount,
    },
    classes: interestCount ? "interest-hit" : "",
  };
}

function buildNetworkEdgeElement(e) {
  const flip = Boolean(isAcrossScope() && e.signFlip);
  const lineStyle = flip ? "dashed" : edgeConcordanceStyle(e.correlation, e.pathway_a, e.pathway_b);
  const classes = [];
  if (flip) classes.push("sign-flip");
  else if (lineStyle === "dashed") classes.push("discordant");
  return {
    data: {
      id: networkEdgeElementId(e.pathway_a, e.pathway_b),
      source: e.pathway_a,
      target: e.pathway_b,
      correlation: e.correlation,
      overlap_coefficient: e.overlap_coefficient,
      jaccard_index: e.jaccard_index,
      color: flip ? SIGN_FLIP_COLOR : edgeColor(e.correlation),
      lineStyle,
      signFlip: flip,
      tissueSummary: flip || (e.byTissue && isAcrossScope()) ? formatAcrossEdgeSummary(e) : "",
    },
    classes: classes.join(" "),
  };
}

function positionForNewNetworkNode(name, edges) {
  const neighbors = [];
  for (const e of edges) {
    const other = e.pathway_a === name ? e.pathway_b : e.pathway_b === name ? e.pathway_a : null;
    if (!other) continue;
    const node = cy.getElementById(other);
    if (node.nonempty() && !isClusterLabelNode(node)) neighbors.push(node);
  }
  if (neighbors.length) {
    let x = 0;
    let y = 0;
    neighbors.forEach((n) => {
      const p = n.position();
      x += p.x;
      y += p.y;
    });
    return { x: x / neighbors.length, y: y / neighbors.length };
  }
  const ext = cy.extent();
  return { x: (ext.x1 + ext.x2) / 2, y: (ext.y1 + ext.y2) / 2 };
}

function bindNetworkCyHandlers() {
  if (!isCyLive()) return;
  cy.on("tap", "node", (evt) => {
    evt.preventDefault();
    const node = evt.target;
    if (isClusterLabelNode(node)) return;
    const name = node.data("fullName") || node.id();
    const already =
      graphNodeTableBody &&
      graphNodeTableBody.querySelector(`tr.is-selected[data-pathway="${CSS.escape(String(name))}"]`);
    if (already) {
      clearNetworkNodeSelection();
      return;
    }
    selectNetworkNode(node);
  });
  cy.on("tap", (evt) => {
    if (evt.target === cy) clearNetworkNodeSelection();
  });
  cy.on("free", "node", releaseNetworkGrab);
  cy.on("mouseup", releaseNetworkGrab);
  cy.on("mouseover", "node", (evt) => {
    showNodeTooltip(evt.target);
  });
  cy.on("mouseout", "node", hideNodeTooltip);
  cy.on("mouseover", "edge", (evt) => {
    const edge = evt.target;
    const a = pathwayLabel(edge.data("source"));
    const b = pathwayLabel(edge.data("target"));
    const r = formatCorrelation(edge.data("correlation"));
    const oc = formatGeneSetMetric(edge.data("overlap_coefficient"));
    const ji = formatGeneSetMetric(edge.data("jaccard_index"));
    const bits = [`r=${r}`];
    if (oc) bits.push(`overlap=${oc}`);
    if (ji) bits.push(`Jaccard=${ji}`);
    const summary = edge.data("tissueSummary");
    nodeInfo.textContent = summary
      ? `${a} — ${b}: ${bits.join(" · ")} · ${summary}`
      : `${a} — ${b}: ${bits.join(" · ")}`;
  });
  cy.on("mouseout", "edge", () => {
    nodeInfo.textContent = "";
  });
  cy.on("pan zoom", hideNodeTooltip);
}

function syncNetworkElements(edges) {
  if (!isCyLive() || !lastQuery) {
    renderNetwork(edges);
    return;
  }
  updateEdgeScaleCaches(edges);
  hideNodeTooltip();
  removeHubMapClusterLabels(cy);
  const nodeIds = collectNetworkNodeIds(edges);
  const degree = networkNodeDegreeMap(edges);
  const edgeById = new Map();
  for (const e of edges) {
    edgeById.set(networkEdgeElementId(e.pathway_a, e.pathway_b), e);
  }

  const selectedName =
    cy.nodes(":selected").filter((n) => !isClusterLabelNode(n)).map((n) => n.id())[0] || null;

  cy.batch(() => {
    cy.edges().forEach((edge) => {
      if (!edgeById.has(edge.id())) edge.remove();
    });
    cy.nodes().forEach((node) => {
      if (isClusterLabelNode(node)) return;
      if (!nodeIds.has(node.id())) node.remove();
    });

    for (const name of nodeIds) {
      const existing = cy.getElementById(name);
      const spec = buildNetworkNodeElement(name, degree);
      if (existing.nonempty()) {
        const { id, ...nodeData } = spec.data;
        existing.data(nodeData);
        existing.classes(spec.classes || "");
      } else {
        cy.add({
          group: "nodes",
          data: spec.data,
          classes: spec.classes || "",
          position: positionForNewNetworkNode(name, edges),
        });
      }
    }

    for (const e of edges) {
      const spec = buildNetworkEdgeElement(e);
      const existing = cy.getElementById(spec.data.id);
      if (existing.nonempty()) {
        const { id, source, target, ...edgeData } = spec.data;
        existing.data(edgeData);
        existing.classes(spec.classes || "");
      } else if (cy.getElementById(e.pathway_a).nonempty() && cy.getElementById(e.pathway_b).nonempty()) {
        cy.add({ group: "edges", data: spec.data, classes: spec.classes || "" });
      }
    }
  });

  if (selectedName && (!nodeIds.has(selectedName) || cy.getElementById(selectedName).empty())) {
    clearNetworkNodeSelection();
  }

  if (usesMapNodeStyle()) applyEnrichmentMapClusterIds(cy, edges);
  applyPackedEdgeClasses();
  if (clusterLabelsEnabled()) placeHubMapClusterLabels(cy);
  cy.style(networkStyles());
  updateNetworkStyleLegend();
  requestAnimationFrame(() => {
    if (isCyLive()) cy.resize();
  });
}

function renderNetwork(edges) {
  updateEdgeScaleCaches(edges);
  const nodeIds = collectNetworkNodeIds(edges);
  const degree = networkNodeDegreeMap(edges);
  const nodes = Array.from(nodeIds).map((name) => buildNetworkNodeElement(name, degree));
  const edgeEls = edges.map((e) => buildNetworkEdgeElement(e));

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
    boxSelectionEnabled: false,
    autoungrabify: false,
  });
  if (usesMapNodeStyle()) applyEnrichmentMapClusterIds(cy, edges);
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

  bindNetworkCyHandlers();
}
