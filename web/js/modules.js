"use strict";
/* Stable modules via consensus Leiden (part of the PCxN Explore app; classic script, shares the global scope -
 * see index.html for load order). Pure functions, no DOM: also loaded by tests/test_modules_js.py under Node.
 *
 * Ported from Genedex (genedex-app web/index.html, commit 4a72626: seededRandom, leidenGraph, leidenDegrees,
 * leiden, consensusCluster). The algorithm is unchanged; class-field arrow functions became plain functions and
 * `this.` references were dropped. Used by computePathwayClustering (network-style.js) when
 * clusterMethod === "leiden".
 */

// seeded random numbers (mulberry32), so the clustering comes out the same every time
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A graph for leiden(): node i's neighbours are nbr[off[i]] .. nbr[off[i + 1] - 1] with weights w[...]; self = weight
// of the edges inside an aggregated node; k = degree (self-loops count twice); m2 = sum of degrees.
// edges: [{ a, b, w }] between node indices 0..n-1, each pair once.
function leidenGraph(n, edges) {
  const cnt = new Int32Array(n), self = new Float64Array(n);
  edges.forEach((e) => { if (e.a === e.b) self[e.a] += e.w; else { cnt[e.a]++; cnt[e.b]++; } });
  const off = new Int32Array(n + 1); for (let i = 0; i < n; i++) off[i + 1] = off[i] + cnt[i];
  const pos = off.slice(0, n), nbr = new Int32Array(off[n]), w = new Float64Array(off[n]);
  edges.forEach((e) => { if (e.a === e.b) return; nbr[pos[e.a]] = e.b; w[pos[e.a]++] = e.w; nbr[pos[e.b]] = e.a; w[pos[e.b]++] = e.w; });
  return leidenDegrees(n, off, nbr, w, self);
}

function leidenDegrees(N, off, nbr, w, self) {
  const k = new Float64Array(N); let m2 = 0;
  for (let i = 0; i < N; i++) { let d = 2 * self[i]; for (let t = off[i]; t < off[i + 1]; t++) d += w[t]; k[i] = d; m2 += d; }
  return { N, off, nbr, w, self, k, m2 };
}

// Leiden community detection (Traag, Waltman & van Eck 2019, Sci Rep 9:5233) maximising modularity, as igraph's
// cluster_leiden(objective_function = "modularity", beta = 0.01, n_iterations = -1). Each pass:
//   1. fast local moving: nodes, in random order, move to the neighbouring community with the largest gain in
//      modularity (or to an empty one if every move loses); the neighbours of a moved node are visited again
//   2. refinement: inside each community, nodes that are still alone merge into well-connected subgroups of it,
//      chosen at random with probability ~ exp(gain / 0.01), so every community stays connected
//   3. the refined subgroups become the nodes of the next level, which starts from the communities of step 1
// Passes repeat, each from the last result, until the partition stops changing.
// G0 = leidenGraph(n, edges). Returns the community of each node.
function leiden(G0, seed) {
  const rnd = seededRandom(seed), THETA = 0.01, EPS = 1e-12, n = G0.N;
  const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; };
  const range = (N) => Array.from({ length: N }, (_, i) => i);
  if (!G0.m2) return range(n);
  // 1. fast local moving; comm = community of each node (ids 0..N-1), changed in place
  const moveNodes = (G, comm) => {
    const N = G.N, tot = new Float64Array(N), cnt = new Int32Array(N);
    for (let i = 0; i < N; i++) { tot[comm[i]] += G.k[i]; cnt[comm[i]]++; }
    const empty = []; for (let c = N - 1; c >= 0; c--) if (!cnt[c]) empty.push(c);
    const queue = shuffle(range(N)), inQ = new Uint8Array(N).fill(1);
    const wTo = new Float64Array(N), seen = new Int32Array(N).fill(-1), touched = [];
    for (let head = 0; head < queue.length; head++) {
      const i = queue[head], ci = comm[i], ki = G.k[i], t0 = G.off[i], t1 = G.off[i + 1];
      inQ[i] = 0;
      for (let t = t0; t < t1; t++) { const c = comm[G.nbr[t]]; if (seen[c] !== head) { seen[c] = head; wTo[c] = 0; touched.push(c); } wTo[c] += G.w[t]; }
      tot[ci] -= ki; cnt[ci]--;
      let best = ci, bestGain = (seen[ci] === head ? wTo[ci] : 0) - tot[ci] * ki / G.m2;
      for (const c of touched) { if (c === ci) continue; const g = wTo[c] - tot[c] * ki / G.m2; if (g > bestGain + EPS) { best = c; bestGain = g; } }
      if (bestGain < -EPS && cnt[ci] > 0) best = empty.pop();   // every move loses: start a community of its own
      tot[best] += ki; cnt[best]++; comm[i] = best;
      if (best !== ci) {
        if (!cnt[ci]) empty.push(ci);
        for (let t = t0; t < t1; t++) { const j = G.nbr[t]; if (!inQ[j] && comm[j] !== best) { inQ[j] = 1; queue.push(j); } }
      }
      touched.length = 0;
    }
  };
  // 2. refinement of comm; returns the subgroup of each node (named after the node that started it)
  const refine = (G, comm) => {
    const N = G.N, ref = Int32Array.from(range(N)), totR = Float64Array.from(G.k), extR = new Float64Array(N), alone = new Uint8Array(N).fill(1);
    const totC = new Float64Array(N); for (let i = 0; i < N; i++) totC[comm[i]] += G.k[i];
    for (let i = 0; i < N; i++) for (let t = G.off[i]; t < G.off[i + 1]; t++) if (comm[G.nbr[t]] === comm[i]) extR[i] += G.w[t];
    const wTo = new Float64Array(N), seen = new Int32Array(N).fill(-1), touched = [], cand = [], gain = [];
    for (const v of shuffle(range(N))) {
      if (!alone[v]) continue;
      const C = comm[v], kv = G.k[v];
      if (extR[v] < kv * (totC[C] - kv) / G.m2 - EPS) continue;   // not well connected to the rest of its community
      for (let t = G.off[v]; t < G.off[v + 1]; t++) {
        const j = G.nbr[t]; if (comm[j] !== C) continue;
        const T = ref[j]; if (seen[T] !== v) { seen[T] = v; wTo[T] = 0; touched.push(T); } wTo[T] += G.w[t];
      }
      cand.length = 0; gain.length = 0; cand.push(v); gain.push(0);   // staying alone is a candidate (gain 0)
      let gMax = 0;
      for (const T of touched) {
        if (extR[T] < totR[T] * (totC[C] - totR[T]) / G.m2 - EPS) continue;   // subgroup not well connected
        const g = wTo[T] - totR[T] * kv / G.m2; if (g < 0) continue;
        cand.push(T); gain.push(g); if (g > gMax) gMax = g;
      }
      touched.length = 0;
      let pick = v;
      if (cand.length > 1) {
        let sum = 0; for (let q = 0; q < gain.length; q++) { gain[q] = Math.exp((gain[q] - gMax) / THETA); sum += gain[q]; }
        let r = rnd() * sum; pick = cand[cand.length - 1];
        for (let q = 0; q < cand.length; q++) { r -= gain[q]; if (r <= 0) { pick = cand[q]; break; } }
      }
      if (pick !== v) {
        extR[pick] += extR[v] - 2 * wTo[pick]; totR[pick] += kv;
        ref[v] = pick; extR[v] = 0; totR[v] = 0; alone[v] = 0; alone[pick] = 0;
      }
    }
    return ref;
  };
  // 3. the next level: one node per group of part
  const aggregate = (G, part) => {
    const id = new Int32Array(G.N).fill(-1); let M = 0;
    for (let i = 0; i < G.N; i++) if (id[part[i]] < 0) id[part[i]] = M++;
    const to = new Int32Array(G.N); for (let i = 0; i < G.N; i++) to[i] = id[part[i]];
    const mOff = new Int32Array(M + 1); for (let i = 0; i < G.N; i++) mOff[to[i] + 1]++;
    for (let a = 0; a < M; a++) mOff[a + 1] += mOff[a];
    const mPos = mOff.slice(0, M), mem = new Int32Array(G.N); for (let i = 0; i < G.N; i++) mem[mPos[to[i]]++] = i;
    const self = new Float64Array(M), acc = new Float64Array(M), seen = new Int32Array(M).fill(-1), touched = [];
    const off = new Int32Array(M + 1), nbrL = [], wL = [];
    for (let a = 0; a < M; a++) {
      for (let q = mOff[a]; q < mOff[a + 1]; q++) {
        const i = mem[q]; self[a] += G.self[i];
        for (let t = G.off[i]; t < G.off[i + 1]; t++) {
          const j = G.nbr[t], b = to[j];
          if (b === a) { if (j > i) self[a] += G.w[t]; continue; }   // each edge inside the group once
          if (seen[b] !== a) { seen[b] = a; acc[b] = 0; touched.push(b); }
          acc[b] += G.w[t];
        }
      }
      for (const b of touched) { nbrL.push(b); wL.push(acc[b]); }
      touched.length = 0; off[a + 1] = nbrL.length;
    }
    return { G: leidenDegrees(M, off, Int32Array.from(nbrL), Float64Array.from(wL), self), to };
  };
  const relabel = (a) => { const m = new Map(); return Int32Array.from(a, (c) => { if (!m.has(c)) m.set(c, m.size); return m.get(c); }); };
  const nDistinct = (a) => new Set(a).size;
  // one pass from a starting partition of the original nodes
  const pass = (start) => {
    let G = G0, comm = relabel(start), at = Int32Array.from(range(n));   // at = node of each original node at this level
    for (let level = 0; level < 100; level++) {
      moveNodes(G, comm);
      if (nDistinct(comm) === G.N) break;   // every node alone: done
      let ref = refine(G, comm);
      if (nDistinct(ref) === G.N) ref = comm;   // refinement merged nothing: aggregate by the communities (as igraph)
      const { G: G2, to } = aggregate(G, ref);
      const comm2 = new Int32Array(G2.N); for (let i = 0; i < G.N; i++) comm2[to[i]] = comm[i];
      at = Int32Array.from(at, (x) => to[x]); G = G2; comm = relabel(comm2);
    }
    return relabel(Int32Array.from(at, (x) => comm[x]));
  };
  let memb = pass(range(n));
  for (let it = 0; it < 50; it++) {
    const next = pass(memb);
    if (next.every((c, i) => c === memb[i])) break;
    memb = next;
  }
  return Array.from(memb);
}

// Consensus clustering, as in HumanBase functional module discovery (humanbase.readthedocs.io/en/latest/modules.html),
// with Leiden in place of Louvain: Leiden is run `runs` times with seeds 1..runs; two nodes that are in the same
// cluster in at least `share` of the runs are joined, and the groups joined this way are the result (a node joined to
// none is a group on its own). Returns the group of each node (the same number = the same group).
function consensusCluster(n, edges, runs, share) {
  const sig = new Int32Array(n * runs);   // cluster of node i in run r at i * runs + r
  const G0 = leidenGraph(n, edges);   // built once for all runs
  for (let r = 0; r < runs; r++) { const c = leiden(G0, r + 1); for (let i = 0; i < n; i++) sig[i * runs + r] = c[i]; }
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const maxApart = runs - Math.ceil(share * runs - 1e-9);   // runs a pair may be apart and still be joined
  for (let i = 0; i < n; i++) {
    const a = i * runs;
    for (let j = i + 1; j < n; j++) {
      const b = j * runs; let apart = 0;
      for (let r = 0; r < runs && apart <= maxApart; r++) if (sig[a + r] !== sig[b + r]) apart++;
      if (apart <= maxApart) { const x = find(i), y = find(j); if (x !== y) parent[x] = y; }
    }
  }
  return Array.from({ length: n }, (_, i) => find(i));
}

// PCxN glue: consensus modules over named nodes.
// names: node names, sorted (the caller sorts so results do not depend on table order).
// weighted: [{ a: name, b: name, w > 0 }]; a pair may repeat (the largest weight is kept).
// Returns { modules: [[name, ...], ...] (size >= minSize, largest first; ties: lowest member name first),
//           unassigned: [name, ...] (no edge, or no partner joined in >= share of runs) }.
function consensusModules(names, weighted, { runs = 100, share = 0.9, minSize = 2 } = {}) {
  const idx = new Map(names.map((name, i) => [name, i]));
  const best = new Map();
  for (const e of weighted) {
    const i = idx.get(e.a);
    const j = idx.get(e.b);
    if (i == null || j == null || i === j || !(e.w > 0)) continue;
    const key = i < j ? i * names.length + j : j * names.length + i;
    if (!best.has(key) || e.w > best.get(key).w) best.set(key, { a: Math.min(i, j), b: Math.max(i, j), w: e.w });
  }
  const edges = Array.from(best.values()).sort((x, y) => x.a - y.a || x.b - y.b);
  const comm = edges.length ? consensusCluster(names.length, edges, runs, share) : names.map((_, i) => i);
  const groups = new Map();
  comm.forEach((c, i) => {
    if (!groups.has(c)) groups.set(c, []);
    groups.get(c).push(names[i]);
  });
  const modules = [];
  const unassigned = [];
  for (const members of groups.values()) {
    members.sort((a, b) => String(a).localeCompare(String(b)));
    if (members.length >= minSize) modules.push(members);
    else unassigned.push(...members);
  }
  modules.sort((a, b) => b.length - a.length || String(a[0]).localeCompare(String(b[0])));
  unassigned.sort((a, b) => String(a).localeCompare(String(b)));
  return { modules, unassigned };
}

// Module-then-pack layout, ported unchanged from Genedex moduleLayout (genedex-app web/index.html, commit 4a72626).
// net = { nodes: [{ module }], edges: [{ a, b, w }] } (node indices); shown = Set of module ids to lay out.
// Each module: Fruchterman-Reingold on its own edges (repulsion 1/d between every pair, attraction d^2 x weight, a
// weak pull to the middle), started from seeded random points. Then modules are packed: the first (lowest id) at the
// centre, each next one touching an already placed module, at the free spot nearest the modules it shares the most
// edge weight with, with no overlapping bounding circles; y counts more than x so modules spread across wide screens.
// Distance unit 1 = ideal edge length. Returns { ids, members: Map<module, [node]>, pos: Map<node, {x, y}> }.
// PCxN addition: opts.minSpacing (default 0 = Genedex behaviour) scales each module's laid-out points up, about their
// centre, until the median nearest-neighbour distance is at least minSpacing, so dense modules (where attraction
// along many edges packs the points together) leave room for labels.
// opts.gap (default 1.6 = Genedex) is the free space between module circles.
function moduleLayout(net, shown, opts = {}) {
  const minSpacing = opts.minSpacing || 0;
  const rnd = seededRandom(7);
  const members = new Map(), inside = new Map();
  net.nodes.forEach((nd, i) => { if (!shown.has(nd.module)) return; if (!members.has(nd.module)) members.set(nd.module, []); members.get(nd.module).push(i); });
  net.edges.forEach((e) => { const m = net.nodes[e.a].module; if (m !== net.nodes[e.b].module || !members.has(m)) return; if (!inside.has(m)) inside.set(m, []); inside.get(m).push(e); });
  const ids = [...members.keys()].sort((a, b) => a - b), local = new Map(), radius = new Map();
  ids.forEach((m) => {
    const mem = members.get(m), n = mem.length, at = new Map(mem.map((i, k) => [i, k]));
    const es = (inside.get(m) || []).map((e) => [at.get(e.a), at.get(e.b), e.w]);
    const X = new Float64Array(n), Y = new Float64Array(n), dx = new Float64Array(n), dy = new Float64Array(n);
    for (let k = 0; k < n; k++) { const r = Math.sqrt(rnd() * n) * 0.6, t = rnd() * 2 * Math.PI; X[k] = r * Math.cos(t); Y[k] = r * Math.sin(t); }
    let temp = Math.sqrt(n) * 0.5 + 0.5;
    const iters = n > 400 ? 120 : 300;
    for (let it = 0; it < iters; it++) {
      dx.fill(0); dy.fill(0);
      // repulsion 1/d between every pair, attraction d^2 x weight along each edge (distance unit k = 1)
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        let ex = X[a] - X[b], ey = Y[a] - Y[b], d2 = ex * ex + ey * ey;
        if (d2 < 1e-9) { ex = (rnd() - 0.5) * 1e-3; ey = (rnd() - 0.5) * 1e-3; d2 = ex * ex + ey * ey; }
        const f = 1 / d2; dx[a] += ex * f; dy[a] += ey * f; dx[b] -= ex * f; dy[b] -= ey * f;
      }
      for (const [a, b, w] of es) { const ex = X[a] - X[b], ey = Y[a] - Y[b], f = Math.sqrt(ex * ex + ey * ey) * w; dx[a] -= ex * f; dy[a] -= ey * f; dx[b] += ex * f; dy[b] += ey * f; }
      for (let a = 0; a < n; a++) {
        dx[a] -= X[a] * 0.08; dy[a] -= Y[a] * 0.08;   // a weak pull to the middle keeps loose lists close
        const d = Math.sqrt(dx[a] * dx[a] + dy[a] * dy[a]); if (d < 1e-12) continue;
        const lim = Math.min(d, temp); X[a] += dx[a] / d * lim; Y[a] += dy[a] / d * lim;
      }
      temp = Math.max(0.005, temp * 0.97);
    }
    let cx = 0, cy = 0, R = 0;
    for (let k = 0; k < n; k++) { cx += X[k] / n; cy += Y[k] / n; }
    for (let k = 0; k < n; k++) { X[k] -= cx; Y[k] -= cy; }
    if (minSpacing > 0 && n > 1) {
      const nn = [];
      for (let a = 0; a < n; a++) { let b0 = Infinity; for (let b = 0; b < n; b++) if (a !== b) b0 = Math.min(b0, Math.hypot(X[a] - X[b], Y[a] - Y[b])); nn.push(b0); }
      nn.sort((p, q) => p - q);
      const med = nn[Math.floor(n / 2)];
      if (med > 1e-9 && med < minSpacing) { const f = minSpacing / med; for (let k = 0; k < n; k++) { X[k] *= f; Y[k] *= f; } }
    }
    for (let k = 0; k < n; k++) R = Math.max(R, Math.hypot(X[k], Y[k]));
    local.set(m, { mem, X, Y }); radius.set(m, R + 0.7);
  });
  // edges between modules, summed weights
  const key = (a, b) => (a < b ? a + "-" + b : b + "-" + a), link = new Map();
  net.edges.forEach((e) => { const ma = net.nodes[e.a].module, mb = net.nodes[e.b].module; if (ma !== mb && members.has(ma) && members.has(mb)) link.set(key(ma, mb), (link.get(key(ma, mb)) || 0) + e.w); });
  const centre = new Map(), gap = opts.gap || 1.6, steps = ids.length > 120 ? 12 : 36;
  ids.forEach((m, n0) => {
    const R = radius.get(m);
    if (!n0) { centre.set(m, { x: 0, y: 0 }); return; }
    let best = null, right = 0;
    centre.forEach((c, q) => {
      right = Math.max(right, c.x + radius.get(q));
      const D = radius.get(q) + R + gap;
      for (let st = 0; st < steps; st++) {
        const t = 2 * Math.PI * st / steps, x = c.x + D * Math.cos(t), y = c.y + D * Math.sin(t);
        let ok = true;
        for (const [q2, c2] of centre) if (Math.hypot(x - c2.x, y - c2.y) < radius.get(q2) + R + gap - 1e-6) { ok = false; break; }
        if (!ok) continue;
        let ws = 0, wd = 0;
        centre.forEach((c2, q2) => { const w = link.get(key(m, q2)) || 0; if (w) { ws += w; wd += w * Math.hypot(x - c2.x, y - c2.y); } });
        // y counts more than x, so the modules spread across a wide screen
        const score = (ws ? wd / ws : 0) + Math.hypot(x, y * 1.4) * (ws ? 0.25 : 1);
        if (!best || score < best.score) best = { x, y, score };
      }
    });
    centre.set(m, best || { x: right + R + gap, y: 0 });
  });
  const pos = new Map();
  ids.forEach((m) => { const { mem, X, Y } = local.get(m), c = centre.get(m); mem.forEach((i, k) => pos.set(i, { x: c.x + X[k], y: c.y + Y[k] })); });
  return { ids, members, pos, centre, radius };
}

// PCxN glue for the packed layout. groups: [[name, ...], ...] in module order (M1 first); unassigned: names that are
// in no module (in placement order, e.g. seeds first); weighted: [{ a: name, b: name, w > 0 }].
// PCxN keeps every pathway (Genedex drops lists without a module): each unassigned pathway is packed as a module of
// its own after the real modules, so it lands beside the module it is most linked to. Returns Map<name, {x, y}> in
// layout units (1 = ideal edge length).
const PACKED_LAYOUT_MIN_SPACING = 1.1;
const PACKED_LAYOUT_GAP = 3; // wider than Genedex (1.6): PCxN draws many more edges between modules

function packedModulePositions(groups, unassigned, weighted, minSpacing = PACKED_LAYOUT_MIN_SPACING) {
  const names = [];
  const nodes = [];
  const idx = new Map();
  const all = groups.map((g) => g.slice());
  for (const name of unassigned) all.push([name]);
  all.forEach((members, m) => {
    for (const name of members) {
      if (idx.has(name)) continue;
      idx.set(name, names.length);
      names.push(name);
      nodes.push({ module: m });
    }
  });
  const edges = [];
  for (const e of weighted) {
    const a = idx.get(e.a);
    const b = idx.get(e.b);
    if (a == null || b == null || a === b || !(e.w > 0)) continue;
    edges.push({ a, b, w: e.w });
  }
  const shown = new Set(all.map((_, m) => m));
  const lay = moduleLayout({ nodes, edges }, shown, { minSpacing, gap: PACKED_LAYOUT_GAP });
  const out = new Map();
  lay.pos.forEach((p, i) => out.set(names[i], p));
  return out;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    seededRandom, leidenGraph, leidenDegrees, leiden, consensusCluster, consensusModules,
    moduleLayout, packedModulePositions,
  };
}
