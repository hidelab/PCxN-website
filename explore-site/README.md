# PCxN Explore

Live UI for the Pathway Co-Activity Map (HumanBase-inspired theme).

## Run

From the **repo root** (so local `output/` still works with `config.js`):

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000/explore-site/index.html`.

Point `explore-site/config.js` `PRODUCTION_DATA_BASE_URL` at Hugging Face or `http://localhost:8000/output` for local data.

The previous UI is archived under `OLD/explore-site-oldversion/` (gitignored via `OLD/`).
