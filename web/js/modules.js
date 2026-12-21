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

if (typeof module !== "undefined" && module.exports) {
  module.exports = { seededRandom, leidenGraph, leidenDegrees, leiden, consensusCluster, consensusModules };
}
