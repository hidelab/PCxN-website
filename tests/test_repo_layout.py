"""Repository layout and web-root checks (no network, no raw data required)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

ROOT_FILES = [
    "README.md", "CITATION.cff", "CHANGELOG.md", "DATA_SOURCES.md", "Makefile",
    "pyproject.toml", "requirements.txt", "requirements-dev.txt",
    ".env.example", ".gitignore", ".gitattributes",
]
WEB_FILES = ["index.html", "documentation.html", "api.html", "js/config.js", "css/style.css", "css/theme-humanbase.css", "images/favicon.svg", "images/pcxn.png"]


def test_standard_root_files_exist():
    for name in ROOT_FILES:
        assert (ROOT / name).is_file(), f"missing {name}"


def test_web_root_assets():
    for name in WEB_FILES:
        assert (ROOT / "web" / name).is_file(), f"missing web/{name}"


def test_pipeline_entry_points_have_docstrings():
    for path in (ROOT / "pipeline").glob("*.py"):
        text = path.read_text().lstrip()
        first = text.split("\n", 2)
        body = text[text.index('"""') :] if '"""' in text[:200] else ""
        assert body, f"{path.name} must start with a docstring stating inputs/outputs"


def test_no_large_tracked_files():
    import subprocess
    files = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True).stdout.split()
    for f in files:
        p = ROOT / f
        if p.is_file():
            assert p.stat().st_size < 50 * 1024 * 1024, f"{f} exceeds 50 MB"


def test_index_local_scripts_exist_and_main_loads_last():
    import re
    html = (ROOT / "web" / "index.html").read_text()
    local = re.findall(r'<script src="(js/[^"?]+)', html)
    assert local[0] == "js/config.js" and local[-1] == "js/main.js"
    for rel in local:
        assert (ROOT / "web" / rel).is_file(), f"missing web/{rel}"
    on_disk = {f"js/{p.name}" for p in (ROOT / "web" / "js").glob("*.js")}
    assert on_disk == set(local), f"unreferenced or missing scripts: {on_disk ^ set(local)}"
