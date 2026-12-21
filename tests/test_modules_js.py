"""Consensus Leiden module clustering (web/js/modules.js), run under Node. Skipped when node is not installed."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
MODULES_JS = ROOT / "web" / "js" / "modules.js"

pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="node not installed")


def run_node(body: str):
    script = f"const m = require({json.dumps(str(MODULES_JS))});\n{body}"
    out = subprocess.run(["node", "-e", script], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


TWO_CLIQUES = """
const A = ["a1", "a2", "a3", "a4", "a5"], B = ["b1", "b2", "b3", "b4", "b5"];
const edges = [];
for (const g of [A, B]) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) edges.push({ a: g[i], b: g[j], w: 0.9 });
edges.push({ a: "a1", b: "b1", w: 0.1 });            // weak bridge
const names = [...A, ...B, "lonely"].sort();          // "lonely" has no edge
"""


def test_two_cliques_become_two_modules_and_isolated_node_is_unassigned():
    res = run_node(TWO_CLIQUES + "console.log(JSON.stringify(m.consensusModules(names, edges)));")
    assert sorted(map(sorted, res["modules"])) == [
        ["a1", "a2", "a3", "a4", "a5"],
        ["b1", "b2", "b3", "b4", "b5"],
    ]
    assert res["unassigned"] == ["lonely"]


def test_deterministic_and_independent_of_edge_order():
    res = run_node(
        TWO_CLIQUES
        + """
const r1 = m.consensusModules(names, edges);
const r2 = m.consensusModules(names, edges.slice().reverse().map(e => ({ a: e.b, b: e.a, w: e.w })));
console.log(JSON.stringify([r1, r2]));
"""
    )
    assert res[0] == res[1]


def test_modules_numbered_largest_first():
    res = run_node(
        """
const big = ["p1", "p2", "p3", "p4", "p5", "p6"], small = ["q1", "q2", "q3"];
const edges = [];
for (const g of [small, big]) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) edges.push({ a: g[i], b: g[j], w: 1 });
console.log(JSON.stringify(m.consensusModules([...big, ...small].sort(), edges)));
"""
    )
    assert [len(x) for x in res["modules"]] == [6, 3]


def test_no_edges_means_everything_unassigned():
    res = run_node('console.log(JSON.stringify(m.consensusModules(["x", "y"], [])));')
    assert res == {"modules": [], "unassigned": ["x", "y"]}


PACKED = """
const A = ["a1", "a2", "a3", "a4", "a5"], B = ["b1", "b2", "b3", "b4"];
const edges = [];
for (const g of [A, B]) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) edges.push({ a: g[i], b: g[j], w: 0.8 });
edges.push({ a: "a1", b: "b1", w: 0.2 });
const run = () => m.packedModulePositions([A, B], ["seed", "lonely"], edges);
const p1 = run(), p2 = run();
const centre = (g) => { let x = 0, y = 0; g.forEach(n => { x += p1.get(n).x / g.length; y += p1.get(n).y / g.length; }); return { x, y }; };
const radius = (g, c) => Math.max(...g.map(n => Math.hypot(p1.get(n).x - c.x, p1.get(n).y - c.y)));
const ca = centre(A), cb = centre(B);
const all = [...A, ...B];
console.log(JSON.stringify({
  placed: p1.size,
  deterministic: JSON.stringify([...p1]) === JSON.stringify([...p2]),
  separated: Math.hypot(ca.x - cb.x, ca.y - cb.y) > radius(A, ca) + radius(B, cb),
  unassignedClear: ["seed", "lonely"].every(n => [[A, ca], [B, cb]].every(([g, c]) => Math.hypot(p1.get(n).x - c.x, p1.get(n).y - c.y) > radius(g, c))),
  spaced: Math.min(...all.map(a => Math.min(...all.filter(b => b !== a).map(b => Math.hypot(p1.get(a).x - p1.get(b).x, p1.get(a).y - p1.get(b).y))))) > 0.5,
}));
"""


def test_packed_layout_is_deterministic_separates_modules_and_places_unassigned_beside_them():
    res = run_node(PACKED)
    assert res == {"placed": 11, "deterministic": True, "separated": True, "unassignedClear": True, "spaced": True}
