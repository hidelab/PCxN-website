# PCxN Explore (live UI)

HumanBase-inspired static UI for the Pathway Co-Activity Map. Host this folder on GitHub Pages.

## Run

From the **repo root** (so a local `output/` tree works if `config.js` points at it):

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000/explore-site/index.html`.

Configure `explore-site/config.js`:

- `PRODUCTION_DATA_BASE_URL` — Hugging Face bucket resolve URL (default) or `http://localhost:8000/output` for local data
- `DATA_BACKEND` — `json` (per-pathway slices) or `parquet-api` (HF Space batch endpoint); override with `?backend=`

See the repo root [README.md](../README.md) for product overview, data counts, and layout. Local archives under `OLD/` are gitignored.
