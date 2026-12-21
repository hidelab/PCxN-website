// Data is served from this Hugging Face dataset (no trailing slash).
const PRODUCTION_DATA_BASE_URL = "https://huggingface.co/buckets/sgupta15/pcxn-explore-data/resolve";
//const PRODUCTION_DATA_BASE_URL = "http://localhost:8000/data/outputs";

function resolveDataBaseUrl() {
  return PRODUCTION_DATA_BASE_URL.replace(/\/$/, "");
}

const DATA_BASE_URL = resolveDataBaseUrl();

// Explore network backend: "json" (per-pathway slices from DATA_BASE_URL) or
// "parquet-api" (Hugging Face Space POST /api/parquet-batch). Override with
// ?backend=json or ?backend=parquet-api (aliases: parquet, api).
const DATA_BACKEND = "json";

const PRODUCTION_PARQUET_API_URL = "https://sgupta15-pcxn.hf.space/api/parquet-batch";

function resolveParquetApiUrl() {
  return String(PRODUCTION_PARQUET_API_URL || "").replace(/\/$/, "");
}

const PARQUET_API_URL = resolveParquetApiUrl();

function resolveDataBackend() {
  try {
    const raw = (new URLSearchParams(window.location.search).get("backend") || "").toLowerCase().trim();
    if (raw === "parquet" || raw === "parquet-api" || raw === "api") return "parquet-api";
    if (raw === "json" || raw === "static" || raw === "slices") return "json";
  } catch (_) {
    /* ignore */
  }
  const configured = typeof DATA_BACKEND === "string" ? DATA_BACKEND.toLowerCase().trim() : "json";
  return configured === "parquet-api" || configured === "parquet" || configured === "api"
    ? "parquet-api"
    : "json";
}

const ACTIVE_DATA_BACKEND = resolveDataBackend();

// Optional public repo link shown in the header. Leave empty to hide it.
const GITHUB_REPO_URL = "";

// Header Documentation link. Points at the in-site rendering of README.md.
const DOCUMENTATION_URL = "documentation.html";
