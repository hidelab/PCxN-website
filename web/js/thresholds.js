"use strict";
/* Edge cutoffs (FDR, |r|, overlap, Jaccard) and threshold banner/controls. (part of the PCxN Explore app; classic script, shares the global scope - see index.html for load order). */

function passesFdrCutoff(edge, fdrCutOff) {
  if (fdrColumn == null || edge[fdrColumn] == null) return false;
  if (pvalueMode === "neg_log10") {
    return edge[fdrColumn] > -Math.log10(fdrCutOff);
  }
  return edge[fdrColumn] < fdrCutOff;
}

function readGeneSetCutoff(inputEl, fallback = 0) {
  const n = parseFloat(inputEl && inputEl.value);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
}

function passesGeneSetCutoffs(edge, overlapCut, jaccardCut) {
  const oc = readOverlapCoefficient(edge);
  const ji = readJaccardIndex(edge);
  const overlapOk = overlapCut <= 0 || (oc != null && oc + 1e-12 >= overlapCut);
  const jaccardOk = jaccardCut <= 0 || (ji != null && ji + 1e-12 >= jaccardCut);
  return overlapOk && jaccardOk;
}

// Render-friendly metric display: convert neg_log10 storage back to an
// ordinary p-value-looking string, since that's what a human expects to read
// even though the on-disk/filtering representation is log-transformed.
function formatMetric(value) {
  if (value === null || value === undefined) return "";
  if (pvalueMode === "neg_log10") {
    return Math.pow(10, -value).toExponential(2);
  }
  return typeof value === "number" ? value.toExponential(2) : String(value);
}
function formatCorrelation(value) {
  return typeof value === "number" ? value.toFixed(3) : String(value);
}

function formatGeneSetMetric(value) {
  if (value === null || value === undefined || value === "") return "";
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(3) : "";
}

function floorCorr(value) {
  return Math.floor(Math.abs(Number(value) || 0) * 100) / 100;
}

function formatCorrCutoff(value) {
  return Number(value).toFixed(2);
}

function defaultThresholdMeta(corrCutOff) {
  const requested = Number(corrCutOff) || 0;
  return {
    requestedCorr: requested,
    effectiveCorr: requested,
    relaxed: false,
    inclusive: false,
    message: "",
    kind: "ok",
  };
}

function hideThresholdBanner() {
  if (!thresholdBanner) return;
  thresholdBanner.hidden = true;
  thresholdBanner.classList.remove("is-error");
  if (thresholdBannerText) thresholdBannerText.textContent = "";
}

function showThresholdBanner(message, kind) {
  if (!thresholdBanner || !thresholdBannerText) return;
  if (!message) {
    hideThresholdBanner();
    return;
  }
  thresholdBannerText.textContent = message;
  thresholdBanner.classList.toggle("is-error", kind === "none");
  thresholdBanner.hidden = false;
}

function syncCorrControls(value, writeUrl = true) {
  const n = Number(value);
  const str = Number.isFinite(n) ? String(n) : "0";
  corrCutoffInput.value = str;
  if (Number(corrSlider.max) < n) corrSlider.max = n;
  if (corrCutoffInput) corrCutoffInput.max = String(Math.max(1, Number(corrSlider.max) || 1));
  corrSlider.value = str;
  updateSliderLabels();
  if (writeUrl) writeUrlState();
}

function applyThresholdUi(cache) {
  if (!cache || cache.status === "error") {
    hideThresholdBanner();
    return;
  }
  if (!corrManuallyAdjusted && cache.effectiveCorr != null) {
    syncCorrControls(cache.effectiveCorr);
  }
  if (cache.thresholdMessage) showThresholdBanner(cache.thresholdMessage, cache.thresholdKind);
  else hideThresholdBanner();
}

function resolveDynamicThreshold(sigEdges, { corrCutoff, fdrCutoff, topN, tissueId }) {
  const requested = Number(corrCutoff) || 0;
  const fdr = Number(fdrCutoff);
  const n = Math.max(0, parseInt(topN, 10) || 0);
  const tissue = tissueId || "this tissue";
  const fdrLabel = Number.isFinite(fdr) ? String(fdr) : "the cutoff";
  const base = defaultThresholdMeta(requested);
  if (n <= 0) {
    return { ...base, edges: sigEdges.filter((e) => Math.abs(e.correlation) > requested) };
  }
  const meeting = sigEdges.filter((e) => Math.abs(e.correlation) > requested);
  if (meeting.length >= n) {
    return { ...base, edges: meeting.slice(0, n) };
  }
  if (sigEdges.length >= n) {
    const taken = sigEdges.slice(0, n);
    const effectiveCorr = floorCorr(taken[n - 1].correlation);
    return {
      edges: taken,
      requestedCorr: requested,
      effectiveCorr,
      relaxed: true,
      inclusive: true,
      kind: "lowered",
      message: `Correlation threshold automatically lowered from ${formatCorrCutoff(requested)} to ${formatCorrCutoff(effectiveCorr)} to display top ${n} correlating pathways.`,
    };
  }
  if (sigEdges.length > 0) {
    const taken = sigEdges.slice();
    const effectiveCorr = floorCorr(taken[taken.length - 1].correlation);
    return {
      edges: taken,
      requestedCorr: requested,
      effectiveCorr,
      relaxed: true,
      inclusive: true,
      kind: "partial",
      message: `Only ${taken.length} statistically significant pathways found. Threshold lowered to ${formatCorrCutoff(effectiveCorr)} to display all available matches.`,
    };
  }
  return {
    ...base,
    edges: [],
    kind: "none",
    message: `No statistically significant correlating pathways (FDR <= ${fdrLabel}) exist for this pathway in ${tissue}.`,
  };
}
