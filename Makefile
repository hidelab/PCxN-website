.PHONY: setup smoke test build serve

PYTHON ?= python3
PORT ?= 8000
SMOKE_OUT ?= .smoke_out

# Install runtime and developer dependencies
setup:
	$(PYTHON) -m pip install -r requirements.txt -r requirements-dev.txt

# Offline check: run the ETL on the tiny bundled fixture (no network, no licensed data)
smoke:
	rm -rf $(SMOKE_OUT)
	$(PYTHON) pipeline/prepare_pcxn_dataset.py --input-dir pipeline/fixtures \
		--output-dir $(SMOKE_OUT) --background-id smoke --slice-format json --sort-by abs_correlation
	@test -f $(SMOKE_OUT)/catalogs_index.json || (echo "smoke: catalogs_index.json missing" && exit 1)
	@test -f $(SMOKE_OUT)/smoke/demo/pathway_index.json || (echo "smoke: pathway_index.json missing" && exit 1)
	rm -rf $(SMOKE_OUT)
	@echo "smoke OK"

# Full automated test suite
test:
	$(PYTHON) -m pytest tests/ -v

# Full ETL: data/inputs/pcxn -> data/outputs (needs the raw <tissue>_pathway_estimates.tsv.gz files)
build:
	$(PYTHON) pipeline/prepare_pcxn_dataset.py --input-dir data/inputs/pcxn \
		--output-dir data/outputs --background-id tcgaprimary --slice-format json --sort-by abs_correlation

# Serve the production web root locally
serve:
	$(PYTHON) -m http.server $(PORT) --directory web
