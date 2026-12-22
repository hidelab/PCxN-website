"use strict";
/* Node/edge styling, clustering, labels and legend. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

function edgeColor(correlation) {
  const abs = Math.abs(Number(correlation));
  const ratio = cachedMaxAbsCorr > 0 && Number.isFinite(abs) ? Math.min(1, abs / cachedMaxAbsCorr) : 0;
  if (!edgeContrastScale) {
    const intensity = Math.round(80 + ratio * 175);
    return correlation >= 0 ? `rgb(${intensity},40,40)` : `rgb(40,40,${intensity})`;
  }
  // Stretch mid-range |r| so similar edges still separate visually.
  const t = Math.pow(ratio, 0.55);
  const intensity = Math.round(50 + t * 205);
  return correlation >= 0 ? `rgb(${intensity},24,24)` : `rgb(24,24,${intensity})`;
}

// Query-set members use their group color; everything else is a neighbor.
function moduleColor(clusterId) {
  return MODULE_COLORS[((clusterId % MODULE_COLORS.length) + MODULE_COLORS.length) % MODULE_COLORS.length];
}

// Seeds/added pathways get their group colour as an outline when the fill shows something else.
function fillHidesGroupColor() {
  return scoreOverlayActive || colorBy === "module";
}

// Precedence: score overlay > module colour (Colour by Module) > group colour > neighbour colour.
function nodeColor(node) {
  if (scoreOverlayActive && !isClusterLabelNode(node)) {
    const rec = pathwayScoreRecord(node.data("fullName") || node.id());
    if (rec && Number.isFinite(rec.auc)) return aucToColor(rec.auc);
    return SCORE_UNSCORED_COLOR;
  }
  if (colorBy === "module" && !isClusterLabelNode(node)) {
    const clusterId = node.data("clusterId");
    return clusterId == null ? MODULE_UNASSIGNED_COLOR : moduleColor(clusterId);
  }
  const groupColor = node.data("groupColor");
  if (groupColor) return cssColor(groupColor, NEIGHBOR_COLOR);
  if (node.data("role") === "added") return ADDED_COLOR;
  return NEIGHBOR_COLOR;
}

function nodeOverlayBorderWidth(node) {
  if (isClusterLabelNode(node)) return 0;
  if (node.hasClass("interest-hit")) return 4;
  if (fillHidesGroupColor() && (node.data("groupColor") || node.data("role") === "added")) return 3;
  return 0;
}

function nodeOverlayBorderColor(node) {
  if (isClusterLabelNode(node)) return "#ffffff";
  if (node.hasClass("interest-hit")) return INTEREST_RING;
  if (fillHidesGroupColor()) {
    const groupColor = node.data("groupColor");
    if (groupColor) return cssColor(groupColor, NEIGHBOR_COLOR);
    if (node.data("role") === "added") return ADDED_COLOR;
  }
  return "#ffffff";
}

const NODE_LABEL_MAX = 15;
const NODE_LABEL_PREFIXES = [
  [/^Pathway\./, ""],
  [/^REACTOME_/, "R_"],
  [/^BIOCARTA_/, "B_"],
  [/^WIKIPATHWAYS_/, "WP_"],
  [/^KEGG_/, "K_"],
  [/^PID_/, "P_"],
];

function usesMapNodeStyle() {
  return true;
}

function clusterLabelsEnabled() {
  return showClusterLabels;
}

function isClusterLabelNode(node) {
  return Boolean(node && (node.hasClass("cluster-label") || node.data("role") === "cluster-label"));
}

const CLUSTER_STOPWORDS = new Set([
  "pathway",
  "pathways",
  "signaling",
  "signalling",
  "of",
  "and",
  "in",
  "to",
  "the",
  "a",
  "an",
  "or",
  "on",
  "at",
  "by",
  "from",
  "for",
  "with",
  "via",
  "into",
  "kegg",
  "reactome",
  "pid",
  "wp",
  "biocarta",
  "wikipathways",
  "medicus",
  "reference",
]);

// Merge simple English plurals so "acid" and "acids" count as one word: -ies -> -y, -s -> "" (but keep -ss, -us,
// -is endings such as "process", "virus", "analysis", and short words).
// Words that look plural but are not (diseases, acronyms and names found in the pathway catalog).
const SINGULAR_EXCEPTIONS = new Set([
  "species", "series", "diabetes", "herpes", "sars", "aids", "rabies", "measles", "mumps", "lupus",
  "gnas", "trans", "oxphos", "krebs", "adherens", "monocytogenes", "cgas", "ptdins", "imds", "lros",
  "ranms", "pdzs", "nuclearrs", "nkcells", "dubs", "pips",
]);

function singularToken(t) {
  if (SINGULAR_EXCEPTIONS.has(t)) return t;
  if (t.length > 4 && /(xes|uses|sses|ches|shes)$/.test(t)) return t.slice(0, -2); // complexes, viruses, processes
  if (t.length > 4 && t.endsWith("ies")) return `${t.slice(0, -3)}y`;
  if (t.length > 3 && t.endsWith("s") && !/(ss|us|is)$/.test(t)) return t.slice(0, -1);
  return t;
}

function clusterLabelTokens(name) {
  return String(name || "")
    .replace(/^Pathway\./, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map(singularToken)
    .filter((t) => t.length > 1 && !CLUSTER_STOPWORDS.has(t) && !/^\d+$/.test(t));
}

function clusterTitle(names) {
  const counts = new Map();
  for (const name of names) {
    for (const token of clusterLabelTokens(name)) {
      counts.set(token, (counts.get(token) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([token]) => token)
    .join(" ");
}

function normalizeClusterWeightMode(value) {
  if (value === "jaccard" || value === "overlap") return value;
  return "correlation";
}

function edgeSimilarityValue(edge, mode = clusterWeightMode) {
  if (!edge) return 0;
  if (mode === "jaccard") {
    const j = Number(edge.jaccard_index);
    return Number.isFinite(j) ? Math.max(0, Math.min(1, j)) : 0;
  }
  if (mode === "overlap") {
    const o = Number(edge.overlap_coefficient);
    return Number.isFinite(o) ? Math.max(0, Math.min(1, o)) : 0;
  }
  return Math.min(1, Math.abs(Number(edge.correlation) || 0));
}

function normalizeClusterMethod(value) {
  return value === "leiden" ? "leiden" : "dendrogram";
}

function setClusterMethod(method, rerender = true) {
  clusterMethod = normalizeClusterMethod(method);
  if (clusterMethodSelect) clusterMethodSelect.value = clusterMethod;
  syncClusterMethodButtons();
  lastPathwayClustering = null;
  updateNetworkStyleLegend();
  if (rerender && (cachedEdges || acrossViewAvailable())) renderAll();
}

// Weight of an edge for consensus Leiden (must be >= 0; 0 = not used for clustering).
function moduleEdgeWeight(edge, mode = clusterWeightMode) {
  if (!edge) return 0;
  if (mode === "correlation" && CLUSTER_SIGN_POLICY === "positive-only") {
    const r = Number(edge.correlation);
    return Number.isFinite(r) && r > 0 ? Math.min(1, r) : 0;
  }
  return edgeSimilarityValue(edge, mode);
}

function moduleClusteringKey(names, weighted, mode) {
  const parts = weighted.map((e) => `${e.a}\u0001${e.b}\u0001${e.w.toFixed(4)}`).sort();
  return `${mode}|${CLUSTER_SIGN_POLICY}|${CONSENSUS_RUNS}|${CONSENSUS_SHARE}|${names.join("\u0002")}|${parts.join("\u0002")}`;
}

// Stable modules for the current edges. Cached by edge set. While a slider is being dragged
// (deferModuleClustering), a cache miss reuses the previous modules for the pathways still shown and
// schedules the full consensus run for when the dragging pauses.
function computeModuleClustering(labels, edges, mode = clusterWeightMode) {
  const weighted = [];
  for (const e of edges || []) {
    const w = moduleEdgeWeight(e, mode);
    if (w > 0) weighted.push({ a: e.pathway_a, b: e.pathway_b, w });
  }
  const key = moduleClusteringKey(labels, weighted, mode);
  if (moduleClusteringCache.has(key)) {
    const hit = moduleClusteringCache.get(key);
    moduleClusteringCache.delete(key);
    moduleClusteringCache.set(key, hit); // refresh LRU position
    return { ...hit, provisional: false };
  }
  if (deferModuleClustering && lastPathwayClustering && lastPathwayClustering.method === "leiden") {
    scheduleModuleRecluster();
    const shown = new Set(labels);
    const modules = [];
    for (const c of lastPathwayClustering.clusters) {
      const kept = c.members.filter((name) => shown.has(name));
      if (kept.length >= MODULE_MIN_SIZE) modules.push(kept);
    }
    const inModule = new Set(modules.flat());
    return { modules, unassigned: labels.filter((name) => !inModule.has(name)), provisional: true };
  }
  const result = consensusModules(labels, weighted, {
    runs: CONSENSUS_RUNS,
    share: CONSENSUS_SHARE,
    minSize: MODULE_MIN_SIZE,
  });
  moduleClusteringCache.set(key, result);
  while (moduleClusteringCache.size > 16) {
    moduleClusteringCache.delete(moduleClusteringCache.keys().next().value);
  }
  return { ...result, provisional: false };
}

function scheduleModuleRecluster() {
  if (moduleReclusterTimer) clearTimeout(moduleReclusterTimer);
  moduleReclusterTimer = setTimeout(() => {
    moduleReclusterTimer = null;
    if (clusterMethod !== "leiden") return;
    lastPathwayClustering = null;
    if (isAcrossScope()) applyAcrossScope();
    else refreshNetworkFilterView();
  }, 250);
}

// Runs a slider/cutoff handler with module clustering deferred (see computeModuleClustering).
function withDeferredModuleClustering(fn) {
  deferModuleClustering = clusterMethod === "leiden";
  try {
    return fn();
  } finally {
    deferModuleClustering = false;
  }
}

function setClusterWeightMode(mode, rerender = true) {
  clusterWeightMode = normalizeClusterWeightMode(mode);
  if (clusterWeightSelect) clusterWeightSelect.value = clusterWeightMode;
  lastPathwayClustering = null;
  updateNetworkStyleLegend();
  if (rerender && (cachedEdges || acrossViewAvailable())) renderAll();
}

function pathwaySimilarityMatrix(edges, mode = clusterWeightMode) {
  const labels = Array.from(new Set(edges.flatMap((e) => [e.pathway_a, e.pathway_b]))).sort((a, b) =>
    String(a).localeCompare(String(b))
  );
  const n = labels.length;
  const index = new Map(labels.map((name, i) => [name, i]));
  const sim = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++) sim[i][i] = 1;
  for (const e of edges || []) {
    const i = index.get(e.pathway_a);
    const j = index.get(e.pathway_b);
    if (i == null || j == null || i === j) continue;
    const s = edgeSimilarityValue(e, mode);
    if (s > sim[i][j]) {
      sim[i][j] = s;
      sim[j][i] = s;
    }
  }
  return { labels, sim, index };
}

function hierarchicalAverageLinkage(sim) {
  const n = sim.length;
  if (n === 0) return null;
  if (n === 1) return { members: [0], height: 0, left: null, right: null };

  const active = [];
  for (let i = 0; i < n; i++) active.push({ members: [i], height: 0, left: null, right: null });

  function clusterDistance(a, b) {
    let sum = 0;
    let count = 0;
    for (const i of a.members) {
      for (const j of b.members) {
        sum += 1 - sim[i][j];
        count += 1;
      }
    }
    return count ? sum / count : 1;
  }

  while (active.length > 1) {
    let bestI = 0;
    let bestJ = 1;
    let bestD = Infinity;
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const d = clusterDistance(active[i], active[j]);
        if (d < bestD) {
          bestD = d;
          bestI = i;
          bestJ = j;
        }
      }
    }
    const left = active[bestI];
    const right = active[bestJ];
    const merged = {
      members: left.members.concat(right.members),
      height: bestD,
      left,
      right,
    };
    if (bestJ > bestI) {
      active.splice(bestJ, 1);
      active.splice(bestI, 1);
    } else {
      active.splice(bestI, 1);
      active.splice(bestJ, 1);
    }
    active.push(merged);
  }
  return active[0];
}

function dendrogramLeafOrder(node) {
  if (!node) return [];
  if (!node.left && !node.right) return node.members.slice();
  return dendrogramLeafOrder(node.left).concat(dendrogramLeafOrder(node.right));
}

function collectDendrogramClusters(node, cutHeight) {
  if (!node) return [];
  if (!node.left && !node.right) return [node.members.slice()];
  if (node.height > cutHeight) {
    return collectDendrogramClusters(node.left, cutHeight).concat(
      collectDendrogramClusters(node.right, cutHeight)
    );
  }
  return [node.members.slice()];
}

function walkMergeHeights(node, out) {
  if (!node || (!node.left && !node.right)) return;
  if (Number.isFinite(node.height)) out.push(node.height);
  walkMergeHeights(node.left, out);
  walkMergeHeights(node.right, out);
}

function chooseDendrogramCut(root, n) {
  const heights = [];
  walkMergeHeights(root, heights);
  heights.sort((a, b) => a - b);
  const candidates = new Set([0.3, 0.4, 0.5, 0.6, 0.7, 0.8]);
  for (let i = 0; i < heights.length; i += Math.max(1, Math.floor(heights.length / 10))) {
    candidates.add(heights[i]);
  }
  if (heights.length) candidates.add(heights[Math.floor(heights.length * 0.55)]);

  let best = { groups: [], cut: 0.5, score: -1 };
  for (const cut of Array.from(candidates).sort((a, b) => a - b)) {
    const groups = collectDendrogramClusters(root, cut).filter(
      (members) => members.length >= 3 && members.length < n
    );
    if (!groups.length) continue;
    const coverage = groups.reduce((sum, g) => sum + g.length, 0);
    const score = groups.length * 1000 + coverage;
    if (score > best.score) best = { groups, cut, score };
  }
  return best;
}

function computePathwayClustering(edges, mode = clusterWeightMode) {
  const { labels, sim } = pathwaySimilarityMatrix(edges || [], mode);
  const n = labels.length;
  if (n === 0) {
    return { mode, labels: [], order: [], assignment: new Map(), clusters: [], cutHeight: null };
  }
  const root = hierarchicalAverageLinkage(sim);
  const orderIdx = dendrogramLeafOrder(root);
  const order = orderIdx.map((i) => labels[i]);
  const assignment = new Map();
  const clusters = [];
  if (clusterMethod === "leiden") {
    const result = computeModuleClustering(labels, edges || [], mode);
    result.modules.forEach((members, id) => {
      clusters.push({ id, members, label: `M${id + 1}` });
      for (const name of members) assignment.set(name, id);
    });
    annotateClusterDescriptions(clusters, labels, edges || []);
    for (const c of clusters) if (c.shortDesc) c.label = `M${c.id + 1} ${c.shortDesc}`;
    return {
      mode,
      method: "leiden",
      labels,
      order,
      assignment,
      clusters,
      unassigned: result.unassigned,
      provisional: result.provisional,
      stable: !result.provisional,
      cutHeight: null,
    };
  }
  const cut = chooseDendrogramCut(root, n);
  const ranked = cut.groups
    .map((members) => members.map((i) => labels[i]))
    .sort((a, b) => b.length - a.length || String(a[0]).localeCompare(String(b[0])));
  ranked.forEach((members, id) => {
    const label = clusterTitle(members) || `cluster ${id + 1}`;
    clusters.push({ id, members, label });
    for (const name of members) assignment.set(name, id);
  });
  annotateClusterDescriptions(clusters, labels, edges || []);
  for (const c of clusters) if (c.shortDesc) c.label = c.shortDesc;
  return {
    mode,
    method: "dendrogram",
    labels,
    order,
    assignment,
    clusters,
    cutHeight: cut.cut,
  };
}

function ensurePathwayClustering(edges) {
  const list = edges || [];
  const clustering = computePathwayClustering(list, clusterWeightMode);
  clustering.edgeCount = list.length;
  lastPathwayClustering = clustering;
  return clustering;
}

function applyEnrichmentMapClusterIds(cyInst, edges) {
  if (!cyInst || cyInst.nodes().length < 3) return;
  const clustering = ensurePathwayClustering(edges || currentlyVisibleEdges());
  cyInst.nodes().forEach((n) => {
    if (isClusterLabelNode(n)) return;
    const name = n.data("fullName") || n.id();
    const clusterId = clustering.assignment.get(name);
    if (clusterId == null) {
      n.removeData("clusterId");
      n.removeData("clusterLabel");
      return;
    }
    const cluster = clustering.clusters.find((c) => c.id === clusterId);
    n.data("clusterId", clusterId);
    n.data("clusterLabel", cluster ? cluster.label : `cluster ${clusterId + 1}`);
    n.data("clusterDesc", cluster && cluster.desc ? cluster.desc : "");
  });
}

function removeHubMapClusterLabels(cyInst) {
  if (!cyInst) return;
  cyInst.nodes(".cluster-label").remove();
}

function placeHubMapClusterLabels(cyInst) {
  if (!cyInst || !clusterLabelsEnabled()) return;
  removeHubMapClusterLabels(cyInst);
  const groups = new Map();
  cyInst.nodes().forEach((n) => {
    if (isClusterLabelNode(n)) return;
    const clusterId = n.data("clusterId");
    if (clusterId == null) return;
    if (!groups.has(clusterId)) groups.set(clusterId, []);
    groups.get(clusterId).push(n);
  });
  groups.forEach((members, clusterId) => {
    if (members.length < 3) return;
    let x = 0;
    let y = 0;
    members.forEach((n) => {
      const p = n.position();
      x += p.x;
      y += p.y;
    });
    const label = members[0].data("clusterLabel") || `cluster ${clusterId + 1}`;
    cyInst.add({
      group: "nodes",
      data: {
        id: `__cluster_label_${clusterId}`,
        label,
        fullName: label,
        clusterDesc: members[0].data("clusterDesc") || "",
        role: "cluster-label",
        groupName: "Cluster",
      },
      classes: "cluster-label",
      position: { x: x / members.length, y: y / members.length },
      selectable: false,
      grabbable: false,
    });
  });
}

function afterNetworkLayout() {
  applyPackedEdgeClasses();
  if (clusterLabelsEnabled()) placeHubMapClusterLabels(cy);
  fitNetwork();
}

function isSpreadOutLayout() {
  return Boolean(layoutSelect && layoutSelect.value === "cose");
}

function fcoseIdealEdgeLength(edge) {
  const spread = isSpreadOutLayout();
  if (!usesMapNodeStyle()) return spread ? 180 : 120;
  const sourceCluster = edge.source().data("clusterId");
  const targetCluster = edge.target().data("clusterId");
  const intra = sourceCluster != null && sourceCluster === targetCluster;
  // Spread out: same cluster-aware idea as Clustered, but longer edges overall.
  if (spread) return intra ? 110 : 220;
  return intra ? 60 : 140;
}

function clusterWeightLegendText() {
  if (clusterMethod === "leiden") {
    const by =
      clusterWeightMode === "jaccard"
        ? "Jaccard index"
        : clusterWeightMode === "overlap"
          ? "overlap coefficient"
          : CLUSTER_SIGN_POLICY === "positive-only"
            ? "positive correlation (r > 0)"
            : "absolute correlation (|r|)";
    return `Clusters are stable modules (consensus Leiden, ${CONSENSUS_RUNS} runs, together in ≥${Math.round(
      CONSENSUS_SHARE * 100
    )}%) by ${by}; heatmap order is hierarchical.`;
  }
  if (clusterWeightMode === "jaccard") {
    return "Network and heatmap share hierarchical clusters by Jaccard index.";
  }
  if (clusterWeightMode === "overlap") {
    return "Network and heatmap share hierarchical clusters by overlap coefficient.";
  }
  return "Network and heatmap share hierarchical clusters by absolute correlation (|r|).";
}

function heatmapClusterHintText() {
  if (clusterMethod === "leiden") {
    return "Stable modules colour the network. Row and column order still follow the hierarchical clustering from Cluster by. CanvasXpress auto-clustering is off so both views stay aligned. Turn on Cluster labels on the graph to name the modules.";
  }
  return "Row/column order follows the same hierarchical cut as the network. CanvasXpress auto-clustering is off so both views stay aligned. Turn on Cluster labels on the graph to name those clusters.";
}

function updateNetworkStyleLegend() {
  if (classicLegendNote) classicLegendNote.hidden = true;
  if (hubmapLegendNote) hubmapLegendNote.hidden = true;
  const heatmapHint = el("heatmapClusterHint");
  if (heatmapHint) heatmapHint.textContent = heatmapClusterHintText();
  if (emLegendNote) {
    emLegendNote.hidden = false;
    const labelsBit = clusterLabelsEnabled()
      ? " Cluster labels name groups that match the Network Heatmap order."
      : "";
    emLegendNote.textContent = edgeContrastScale
      ? "Red edges are positive correlation, blue negative (scaled to the strongest |r| in this view). " +
        "Edge width scales with Jaccard relative to this view (falls back to |r| if Jaccard is missing). " +
        clusterWeightLegendText() +
        labelsBit +
        " Click a node to highlight its neighbors."
      : "Red edges are positive correlation, blue negative. Edge width uses absolute Jaccard (0–1). " +
        clusterWeightLegendText() +
        labelsBit +
        " Click a node to highlight its neighbors.";
  }
}

function syncEdgeContrastToggle() {
  if (!edgeContrastToggle) return;
  edgeContrastToggle.setAttribute("aria-pressed", edgeContrastScale ? "true" : "false");
  edgeContrastToggle.textContent = edgeContrastScale ? "On" : "Off";
}

function applyEdgeContrastInPlace() {
  if (!isCyLive()) return;
  cy.batch(() => {
    cy.edges().forEach((edge) => {
      if (edge.data("signFlip")) return;
      const corr = Number(edge.data("correlation"));
      if (!Number.isFinite(corr)) return;
      edge.data("color", edgeColor(corr));
    });
  });
  cy.style(networkStyles());
}

function setEdgeContrastScale(on, refresh = true) {
  edgeContrastScale = Boolean(on);
  syncEdgeContrastToggle();
  if (refresh) {
    applyEdgeContrastInPlace();
    updateNetworkStyleLegend();
  }
}

function syncClusterLabelsToggle() {
  if (!clusterLabelsToggle) return;
  clusterLabelsToggle.setAttribute("aria-pressed", showClusterLabels ? "true" : "false");
  clusterLabelsToggle.textContent = showClusterLabels ? "On" : "Off";
}

function applyClusterLabelsInPlace() {
  if (!isCyLive()) return;
  removeHubMapClusterLabels(cy);
  if (usesMapNodeStyle()) {
    applyEnrichmentMapClusterIds(cy, currentlyVisibleEdges());
  }
  if (clusterLabelsEnabled()) placeHubMapClusterLabels(cy);
}

function setClusterLabelsVisible(on, updateView = true) {
  showClusterLabels = Boolean(on);
  syncClusterLabelsToggle();
  updateNetworkStyleLegend();
  if (!updateView) return;
  if (isCyLive()) applyClusterLabelsInPlace();
}

function formatNodeLabel(name) {
  let short = String(name || "");
  for (const [pattern, repl] of NODE_LABEL_PREFIXES) {
    if (pattern.test(short)) short = short.replace(pattern, repl);
  }
  if (short.length <= NODE_LABEL_MAX) return short;
  return `${short.slice(0, NODE_LABEL_MAX - 1)}…`;
}

function nodeLabelText(name) {
  const label = pathwayLabel(name);
  return fullNodeNames ? String(label || "") : formatNodeLabel(label);
}

const NODE_LABEL_FONT_FAMILIES = {
  sans: '"Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", Times, serif',
  mono: '"SF Mono", Consolas, Menlo, monospace',
};
const NODE_LABEL_SIZE_PX = {
  small: { classic: 9, map: 8, cluster: 10 },
  medium: { classic: 11, map: 10, cluster: 11 },
  large: { classic: 14, map: 13, cluster: 14 },
};

function nodeLabelFontFamily() {
  return NODE_LABEL_FONT_FAMILIES[nodeLabelFont] || NODE_LABEL_FONT_FAMILIES.sans;
}

function nodeLabelFontSizePx(kind) {
  const row = NODE_LABEL_SIZE_PX[nodeLabelSize] || NODE_LABEL_SIZE_PX.medium;
  return `${row[kind] || row.classic}px`;
}

function nodeLabelWrapStyle() {
  const scale = nodeLabelSize === "large" ? 1.25 : nodeLabelSize === "small" ? 0.9 : 1;
  const px = (n) => `${Math.round(n * scale)}px`;
  if (fullNodeNames) {
    return { wrap: "wrap", maxWidth: usesMapNodeStyle() ? px(140) : px(160) };
  }
  if (usesMapNodeStyle()) return { wrap: "wrap", maxWidth: px(70) };
  return { wrap: "ellipsis", maxWidth: px(80) };
}

function syncColorToggleButtons() {
  document.querySelectorAll(".color-toggle").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.color === colorBy ? "true" : "false");
  });
}

function setColorBy(mode) {
  colorBy = mode === "module" ? "module" : "group";
  syncColorToggleButtons();
  if (isCyLive()) cy.style(networkStyles());
  if (lastQuery) {
    renderLegend();
    renderModulesPanel();
  }
}

function syncNameToggleButtons() {
  document.querySelectorAll(".name-toggle").forEach((btn) => {
    const isFull = btn.dataset.names === "full";
    btn.setAttribute("aria-pressed", isFull === fullNodeNames ? "true" : "false");
  });
}

function setFullNodeNames(on) {
  fullNodeNames = Boolean(on);
  syncNameToggleButtons();
  if (isCyLive()) {
    cy.batch(() => {
      cy.nodes().forEach((n) => {
        if (isClusterLabelNode(n)) return;
        n.data("label", nodeGraphLabel(n.data("fullName") || n.id()));
      });
    });
    cy.style(networkStyles());
  }
  if (isAcrossScope() && activeTab === "heatmap") renderAcrossHeatmap();
}

function syncSizeToggleButtons() {
  document.querySelectorAll(".size-toggle").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.size === nodeLabelSize ? "true" : "false");
  });
}

function syncFontToggleButtons() {
  document.querySelectorAll(".font-toggle").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.font === nodeLabelFont ? "true" : "false");
  });
}

function applyNodeLabelStyle() {
  syncSizeToggleButtons();
  syncFontToggleButtons();
  if (isCyLive()) cy.style(networkStyles());
}

function setNodeLabelSize(size) {
  nodeLabelSize = NODE_LABEL_SIZE_PX[size] ? size : "medium";
  applyNodeLabelStyle();
}

function setNodeLabelFont(font) {
  nodeLabelFont = NODE_LABEL_FONT_FAMILIES[font] ? font : "sans";
  applyNodeLabelStyle();
}
