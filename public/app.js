/* Product Mentions — UI logic. Vanilla ES module, no dependencies, no build step. */

const STORAGE_KEY = "pmui.key";
const LANG_KEY = "pmui.lang";
const DEFAULT_SANDBOX_KEY = "sk_test_sandbox";
const MAX_TEXT = 320;

/* ── i18n ─────────────────────────────────────────────────────── */

const I18N = {
  ro: {
    brandSub: "Interfață pentru API-ul de agregare a mențiunilor",
    badgeSandbox: "Sandbox",
    badgeLive: "Cheie live",
    badgeMissing: "Fără cheie",
    productLabel: "Produs sau brand",
    productPlaceholder: "ex: standing desk, Dyson V15, Notion",
    daysLabel: "Perioadă (zile)",
    sourceLabel: "Surse",
    sourceAll: "Toate",
    sourceWeb: "Web",
    limitLabel: "Rezultate per secțiune",
    searchBtn: "Caută mențiuni",
    demoBtn: "Demo sandbox",
    keySummary: "Cheie API",
    keyHelp:
      "Cheia sandbox returnează date de exemplu, costă $0 și nu contactează nicio sursă externă. Lipește o cheie reală (pmk_live_… / sk_live_…) pentru date live. Cheia e păstrată doar în browserul tău.",
    save: "Salvează",
    reset: "Resetează",
    copyJson: "Copiază JSON",
    downloadJson: "Descarcă .json",
    keywordsTitle: "Cuvinte-cheie frecvente",
    warningsTitle: "Avertismente",
    rawTitle: "Răspuns JSON brut",
    accountTitle: "Cheie & consum",
    accountBtn: "Verifică utilizarea",
    accountHint:
      "Apasă pentru a interoga GET /v1/usage și GET /v1/receipts pentru cheia curentă.",
    footerNote: "Product Mentions Aggregator API · interfața folosește același endpoint public ca agenții.",
    searching: "Se caută mențiuni pentru",
    searchingHint: "Interogăm Reddit și motorul de căutare web. Poate dura până la un minut.",
    cancel: "Anulează",
    done: "Gata",
    doneHint: "mențiuni analizate în",
    errorTitle: "Cererea a eșuat",
    productRequired: "Introdu un produs mai întâi.",
    copyAsCurl: "Copiază ca cURL",
    copied: "Copiat!",
    showMore: "Arată mai mult",
    showLess: "Arată mai puțin",
    comments: "comentarii",
    openSource: "Deschide sursa",
    keywordsEmpty: "Nicio mențiune pentru acest produs.",
    tabComplaints: "Reclamații",
    tabQuestions: "Întrebări",
    tabPraise: "Laude",
    tabPosts: "Postări",
    emptySection: "Nicio mențiune în această categorie.",
    emptyAll: "Nu am găsit mențiuni pentru acest produs în perioada selectată. Încearcă o perioadă mai lungă sau altă sursă.",
    sentimentPositive: "pozitiv",
    sentimentNeutral: "neutru",
    sentimentNegative: "negativ",
    chipMentions: "mențiuni",
    chipPeriod: "perioadă",
    chipSources: "surse",
    chipCost: "cost",
    chipFree: "gratuit",
    chipCached: "din cache",
    chipSandbox: "sandbox",
    chipPartial: "parțial",
    chipReceipt: "recepisă",
    chipRequest: "request id",
    chipGenerated: "generat",
    chipCopy: "Copiază",
    usageRequestsToday: "Cereri azi",
    usageSpendToday: "Cheltuit azi",
    usageSpendTotal: "Total cheltuit",
    usageCap: "Plafon zilnic",
    usageRemaining: "Rămas azi",
    usageRpm: "RPM",
    usageReceipts: "Recepise recente",
    usageNoReceipts: "Nicio recepisă încă.",
    usageKeyName: "Cheie",
    usageRateLimited: "Limitat",
    thTime: "Când",
    thProduct: "Produs",
    thSources: "Surse",
    thTotal: "Mențiuni",
    thCost: "Cost",
    thStatus: "Status",
    usageError: "Nu am putut citi utilizarea",
    badgeSandboxTip: "Cheie sandbox: date de exemplu, fără cost",
    badgeLiveTip: "Cheie live (poate genera cost real)",
    badgeMissingTip: "Adaugă o cheie API pentru a continua",
    keySaved: "Cheie salvată în acest browser.",
    keyReset: "Cheie resetată la sandbox.",
  },
  en: {
    brandSub: "Web interface for the mentions aggregation API",
    badgeSandbox: "Sandbox",
    badgeLive: "Live key",
    badgeMissing: "No key",
    productLabel: "Product or brand",
    productPlaceholder: "e.g. standing desk, Dyson V15, Notion",
    daysLabel: "Period (days)",
    sourceLabel: "Sources",
    sourceAll: "All",
    sourceWeb: "Web",
    limitLabel: "Results per section",
    searchBtn: "Search mentions",
    demoBtn: "Sandbox demo",
    keySummary: "API key",
    keyHelp:
      "The sandbox key returns sample data, costs $0 and never contacts an external source. Paste a real key (pmk_live_… / sk_live_…) for live data. The key is only kept in your browser.",
    save: "Save",
    reset: "Reset",
    copyJson: "Copy JSON",
    downloadJson: "Download .json",
    keywordsTitle: "Top keywords",
    warningsTitle: "Warnings",
    rawTitle: "Raw JSON response",
    accountTitle: "Key & spend",
    accountBtn: "Check usage",
    accountHint: "Click to query GET /v1/usage and GET /v1/receipts for the current key.",
    footerNote: "Product Mentions Aggregator API · this UI uses the same public endpoint as agents.",
    searching: "Searching mentions for",
    searchingHint: "Querying Reddit and the web search provider. Can take up to a minute.",
    cancel: "Cancel",
    done: "Done",
    doneHint: "mentions analysed in",
    errorTitle: "Request failed",
    productRequired: "Enter a product first.",
    copyAsCurl: "Copy as cURL",
    copied: "Copied!",
    showMore: "Show more",
    showLess: "Show less",
    comments: "comments",
    openSource: "Open source",
    keywordsEmpty: "No mentions for this product.",
    tabComplaints: "Complaints",
    tabQuestions: "Questions",
    tabPraise: "Praise",
    tabPosts: "Posts",
    emptySection: "No mentions in this category.",
    emptyAll: "No mentions found for this product in the selected period. Try a longer period or another source.",
    sentimentPositive: "positive",
    sentimentNeutral: "neutral",
    sentimentNegative: "negative",
    chipMentions: "mentions",
    chipPeriod: "period",
    chipSources: "sources",
    chipCost: "cost",
    chipFree: "free",
    chipCached: "cached",
    chipSandbox: "sandbox",
    chipPartial: "partial",
    chipReceipt: "receipt",
    chipRequest: "request id",
    chipGenerated: "generated",
    chipCopy: "Copy",
    usageRequestsToday: "Requests today",
    usageSpendToday: "Spent today",
    usageSpendTotal: "Spent total",
    usageCap: "Daily cap",
    usageRemaining: "Remaining today",
    usageRpm: "RPM",
    usageReceipts: "Recent receipts",
    usageNoReceipts: "No receipts yet.",
    usageKeyName: "Key",
    usageRateLimited: "Rate limited",
    thTime: "When",
    thProduct: "Product",
    thSources: "Sources",
    thTotal: "Mentions",
    thCost: "Cost",
    thStatus: "Status",
    usageError: "Could not read usage",
    badgeSandboxTip: "Sandbox key: sample data, no cost",
    badgeLiveTip: "Live key (may incur real cost)",
    badgeMissingTip: "Add an API key to continue",
    keySaved: "Key saved in this browser.",
    keyReset: "Key reset to sandbox.",
  },
};

let lang = "ro";
let t = (key) => I18N.ro[key] ?? key;

function applyLang(next) {
  lang = I18N[next] ? next : "ro";
  t = (key) => I18N[lang][key] ?? I18N.ro[key] ?? key;
  document.documentElement.lang = lang;
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    /* storage disabled */
  }
  for (const el of document.querySelectorAll("[data-i18n]")) {
    el.textContent = t(el.dataset.i18n);
  }
  for (const el of document.querySelectorAll("[data-i18n-placeholder]")) {
    el.setAttribute("placeholder", t(el.dataset.i18nPlaceholder));
  }
  for (const btn of document.querySelectorAll(".lang-btn")) {
    btn.classList.toggle("is-active", btn.dataset.lang === lang);
  }
  updateKeyBadge();
  if (state.lastResponse) renderResult(state.lastResponse);
  if (state.lastUsage) renderUsage(state.lastUsage);
}

/* ── Elements ─────────────────────────────────────────────────── */

const $ = (id) => document.getElementById(id);
const searchForm = $("searchForm");
const productInput = $("productInput");
const daysSelect = $("daysSelect");
const sourceSelect = $("sourceSelect");
const limitInput = $("limitInput");
const limitOutput = $("limitOutput");
const searchBtn = $("searchBtn");
const demoBtn = $("demoBtn");
const statusEl = $("statusEl");
const resultsEl = $("resultsEl");
const keyInput = $("keyInput");
const keySaveBtn = $("keySaveBtn");
const keyResetBtn = $("keyResetBtn");
const keyNote = $("keyNote");
const keyBadge = $("keyBadge");
const keySummaryValue = $("keySummaryValue");
const resultTitle = $("resultTitle");
const resultSubtitle = $("resultSubtitle");
const metaChips = $("metaChips");
const sentimentBar = $("sentimentBar");
const sentimentLegend = $("sentimentLegend");
const keywordsBlock = $("keywordsBlock");
const keywordsChips = $("keywordsChips");
const warningsBlock = $("warningsBlock");
const warningsList = $("warningsList");
const tabsEl = $("tabs");
const tabPanel = $("tabPanel");
const rawJson = $("rawJson");
const usageBtn = $("usageBtn");
const usageBody = $("usageBody");

/* ── State ────────────────────────────────────────────────────── */

const state = {
  key: "",
  lang: "ro",
  lastResponse: null,
  lastUsage: null,
  lastUsageError: null,
  activeTab: "complaints",
  controller: null,
  loading: false,
};

/* ── Helpers ──────────────────────────────────────────────────── */

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function fmtDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString(lang === "ro" ? "ro-RO" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function fmtDateTime(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString(lang === "ro" ? "ro-RO" : "en-US", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function fmtMoney(value) {
  const n = Number(value) || 0;
  if (n === 0) return "$0";
  return `$${n < 0.01 ? n.toFixed(5) : n.toFixed(4)}`;
}

function isSandboxKey(key) {
  return /(_test|^sk_test_)/.test(key) || key === DEFAULT_SANDBOX_KEY;
}

/* ── API key handling ─────────────────────────────────────────── */

function loadStoredKey() {
  try {
    return localStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

function storeKey(key) {
  try {
    if (key) localStorage.setItem(STORAGE_KEY, key);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

function setKey(key, { silent = false } = {}) {
  state.key = key || "";
  keyInput.value = state.key;
  keySummaryValue.textContent = state.key || "—";
  updateKeyBadge();
  if (!silent) {
    keyNote.hidden = false;
    keyNote.textContent = state.key && !isSandboxKey(state.key) ? t("keySaved") : t("keyReset");
    setTimeout(() => {
      keyNote.hidden = true;
    }, 3500);
  }
}

function updateKeyBadge() {
  const key = state.key;
  keyBadge.classList.remove("badge-sandbox", "badge-live", "badge-missing");
  if (!key) {
    keyBadge.classList.add("badge-missing");
    keyBadge.textContent = t("badgeMissing");
    keyBadge.title = t("badgeMissingTip");
  } else if (isSandboxKey(key)) {
    keyBadge.classList.add("badge-sandbox");
    keyBadge.textContent = t("badgeSandbox");
    keyBadge.title = t("badgeSandboxTip");
  } else {
    keyBadge.classList.add("badge-live");
    keyBadge.textContent = t("badgeLive");
    keyBadge.title = t("badgeLiveTip");
  }
}

async function loadPublicConfig() {
  let sandboxKey = DEFAULT_SANDBOX_KEY;
  try {
    const res = await fetch("/v1/public-config", { headers: { accept: "application/json" } });
    if (res.ok) {
      const cfg = await res.json();
      if (cfg && typeof cfg.default_sandbox_key === "string" && cfg.default_sandbox_key) {
        sandboxKey = cfg.default_sandbox_key;
      }
    }
  } catch {
    /* offline / static preview — fall back to the documented default */
  }

  const stored = loadStoredKey();
  setKey(stored || sandboxKey, { silent: true });
}

keySaveBtn.addEventListener("click", () => {
  const value = keyInput.value.trim();
  setKey(value || DEFAULT_SANDBOX_KEY);
  storeKey(state.key === DEFAULT_SANDBOX_KEY ? "" : state.key);
});

keyResetBtn.addEventListener("click", () => {
  storeKey("");
  setKey(DEFAULT_SANDBOX_KEY);
});

/* ── Search ───────────────────────────────────────────────────── */

limitInput.addEventListener("input", () => {
  limitOutput.textContent = limitInput.value;
});

demoBtn.addEventListener("click", () => {
  if (!productInput.value.trim()) productInput.value = "standing desk";
  if (!state.key || !isSandboxKey(state.key)) {
    storeKey("");
    setKey(DEFAULT_SANDBOX_KEY, { silent: true });
  }
  searchForm.requestSubmit();
});

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  runSearch();
});

function setLoading(on, label, hint) {
  state.loading = on;
  searchBtn.disabled = on;
  searchBtn.classList.toggle("is-loading", on);
  document.body.style.cursor = on ? "progress" : "";
  if (on) {
    statusEl.hidden = false;
    statusEl.className = "panel status-panel is-loading";
    statusEl.replaceChildren(
      el("span", "status-icon", "⏳"),
      (() => {
        const body = el("div", "status-body");
        body.append(el("strong", null, label || t("searching")), el("span", null, hint || t("searchingHint")));
        return body;
      })(),
      (() => {
        const right = el("div", "elapsed");
        const timer = el("span", null, "0.0s");
        right.append(timer);
        return right;
      })(),
      (() => {
        const cancel = el("button", "btn btn-ghost btn-sm", t("cancel"));
        cancel.type = "button";
        cancel.addEventListener("click", () => state.controller?.abort());
        return cancel;
      })(),
    );
    state.startedAt = Date.now();
    state.timer = setInterval(() => {
      const node = statusEl.querySelector(".elapsed span");
      if (node) node.textContent = `${((Date.now() - state.startedAt) / 1000).toFixed(1)}s`;
    }, 100);
  } else {
    clearInterval(state.timer);
  }
}

function showError(error, status) {
  statusEl.hidden = false;
  statusEl.className = "panel status-panel is-error";
  const body = el("div", "status-body");
  body.append(
    el("strong", null, `${t("errorTitle")}${status ? ` · HTTP ${status}` : ""}`),
    el("span", null, error?.message || "Unknown error"),
  );
  if (error?.code) {
    const code = el("span", null);
    code.append(el("code", null, error.code));
    if (error.request_id) code.append(document.createTextNode(`  ·  ${error.request_id}`));
    body.append(code);
  }
  if (error?.details) {
    body.append(el("code", "status-details", JSON.stringify(error.details, null, 2)));
  }
  statusEl.replaceChildren(el("span", "status-icon", "⚠️"), body);
}

async function runSearch() {
  const product = productInput.value.trim();
  if (!product) {
    showError({ code: "missing_param", message: t("productRequired") });
    productInput.focus();
    return;
  }
  if (!state.key) {
    showError({ code: "missing_api_key", message: t("badgeMissingTip") });
    keyDetailsOpen();
    return;
  }

  const params = new URLSearchParams({
    product,
    days: daysSelect.value,
    limit: limitInput.value,
    source: sourceSelect.value,
  });
  syncUrl(params);

  state.controller = new AbortController();
  setLoading(true, `${t("searching")} „${product}”…`);

  const started = performance.now();
  try {
    const res = await fetch(`/v1/mentions?${params.toString()}`, {
      headers: { "x-api-key": state.key, accept: "application/json" },
      signal: state.controller.signal,
    });
    const duration = performance.now() - started;

    let payload = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }

    if (!res.ok || !payload || payload.error) {
      const err = payload?.error || { code: "http_error", message: res.statusText || `HTTP ${res.status}` };
      setLoading(false);
      // Don't leave results for a *different* product on screen next to the error.
      if (state.lastResponse && state.lastResponse.product !== product) {
        state.lastResponse = null;
        resultsEl.hidden = true;
      }
      showError(err, res.ok ? undefined : res.status);
      return;
    }

    setLoading(false);
    state.lastResponse = payload;
    renderResult(payload);
    const secs = (duration / 1000).toFixed(1);
    statusEl.hidden = false;
    statusEl.className = "panel status-panel";
    const body = el("div", "status-body");
    body.append(
      el("strong", null, `${t("done")} ✓`),
      el("span", null, `${payload.total_mentions} ${t("doneHint")} ${secs}s`),
    );
    statusEl.replaceChildren(el("span", "status-icon", "✅"), body);
    resultsEl.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    setLoading(false);
    if (err?.name === "AbortError") {
      statusEl.hidden = true;
      return;
    }
    showError({ code: "network_error", message: err?.message || String(err) });
  } finally {
    state.controller = null;
  }
}

function keyDetailsOpen() {
  const details = $("keyDetails");
  if (details) details.open = true;
}

function syncUrl(params) {
  try {
    const url = new URL(window.location.href);
    url.search = params.toString();
    window.history.replaceState(null, "", url);
  } catch {
    /* ignore */
  }
}

function prefillFromUrl() {
  const url = new URL(window.location.href);
  const product = url.searchParams.get("product");
  if (product) productInput.value = product;
  const days = url.searchParams.get("days");
  if (days && [...daysSelect.options].some((o) => o.value === days)) daysSelect.value = days;
  const source = url.searchParams.get("source");
  if (source && [...sourceSelect.options].some((o) => o.value === source)) sourceSelect.value = source;
  const limit = Number(url.searchParams.get("limit"));
  if (Number.isFinite(limit) && limit >= 5 && limit <= 100) {
    limitInput.value = String(limit);
    limitOutput.textContent = String(limit);
  }
  return Boolean(product);
}

/* ── Rendering ────────────────────────────────────────────────── */

function renderResult(data) {
  resultsEl.hidden = false;
  resultTitle.textContent = `“${data.product}”`;
  resultSubtitle.textContent = `${data.period || `${data.days} days`} · ${
    data.sources_used?.length ? data.sources_used.join(" + ") : "—"
  }`;

  renderMeta(data);
  renderSentiment(data);
  renderKeywords(data);
  renderWarnings(data);
  renderTabs(data);
  rawJson.textContent = JSON.stringify(data, null, 2);
}

function chip(label, value, variant) {
  const node = el("span", `chip${variant ? ` chip-${variant}` : ""}`);
  node.append(document.createTextNode(`${label}: `), el("b", null, value));
  return node;
}

function copyButton(text, small = true) {
  const button = el("button", small ? "btn btn-ghost btn-sm" : "btn btn-ghost", t("chipCopy"));
  button.type = "button";
  button.addEventListener("click", async () => {
    const ok = await copyText(text);
    button.textContent = ok ? t("copied") : "×";
    setTimeout(() => (button.textContent = t("chipCopy")), 1600);
  });
  return button;
}

function renderMeta(data) {
  metaChips.replaceChildren();
  metaChips.append(chip(t("chipMentions"), String(data.total_mentions ?? 0)));
  metaChips.append(chip(t("chipPeriod"), data.period || `${data.days}d`, "info"));
  if (data.sources_used?.length) metaChips.append(chip(t("chipSources"), data.sources_used.join(", "), "info"));

  const cost = Number(data.cost_usd) || 0;
  metaChips.append(chip(t("chipCost"), cost === 0 ? t("chipFree") : fmtMoney(cost), cost === 0 ? "ok" : "warn"));
  if (data.cached) metaChips.append(chip(t("chipCached"), "✓", "ok"));
  if (data.sandbox) metaChips.append(chip(t("chipSandbox"), "✓", "info"));
  if (data.partial) metaChips.append(chip(t("chipPartial"), "✓", "warn"));

  if (data.receipt_id) {
    const node = chip(t("chipReceipt"), String(data.receipt_id));
    node.append(copyButton(String(data.receipt_id)));
    metaChips.append(node);
  }
  if (data.request_id) {
    const node = chip(t("chipRequest"), String(data.request_id));
    node.append(copyButton(String(data.request_id)));
    metaChips.append(node);
  }
  if (data.generated_at) metaChips.append(chip(t("chipGenerated"), fmtDateTime(data.generated_at)));

  const curlBtn = el("button", "btn btn-ghost btn-sm", t("copyAsCurl"));
  curlBtn.type = "button";
  curlBtn.addEventListener("click", async () => {
    const params = new URLSearchParams({
      product: data.product,
      days: data.days,
      limit: limitInput.value,
      source: sourceSelect.value,
    });
    const cmd = `curl -s "${location.origin}/v1/mentions?${params}" \\\n  -H "x-api-key: $PM_API_KEY" | jq`;
    const ok = await copyText(cmd);
    curlBtn.textContent = ok ? t("copied") : "×";
    setTimeout(() => (curlBtn.textContent = t("copyAsCurl")), 1600);
  });
  metaChips.append(curlBtn);
}

function renderSentiment(data) {
  const summary = data.sentiment_summary || { positive: 0, neutral: 0, negative: 0 };
  const counts = data.sentiment_counts || {};
  const total = (summary.positive || 0) + (summary.neutral || 0) + (summary.negative || 0);

  sentimentBar.replaceChildren();
  const parts = [
    ["positive", summary.positive || 0, "seg-pos"],
    ["neutral", summary.neutral || 0, "seg-neu"],
    ["negative", summary.negative || 0, "seg-neg"],
  ];
  for (const [, pct, cls] of parts) {
    const seg = el("div", `seg ${cls}`);
    seg.style.width = `${pct}%`;
    seg.title = `${pct}%`;
    sentimentBar.append(seg);
  }
  sentimentBar.setAttribute(
    "aria-label",
    `${summary.positive}% ${t("sentimentPositive")}, ${summary.neutral}% ${t("sentimentNeutral")}, ${summary.negative}% ${t("sentimentNegative")}`,
  );

  sentimentLegend.replaceChildren();
  const legend = [
    [t("sentimentPositive"), summary.positive || 0, counts.positive ?? 0, "seg-pos"],
    [t("sentimentNeutral"), summary.neutral || 0, counts.neutral ?? 0, "seg-neu"],
    [t("sentimentNegative"), summary.negative || 0, counts.negative ?? 0, "seg-neg"],
  ];
  for (const [label, pct, count, cls] of legend) {
    const item = el("div", "legend-item");
    const dot = el("span", `legend-dot ${cls}`);
    item.append(dot, el("b", null, `${pct}%`));
    item.append(document.createTextNode(`${label} (${count})`));
    sentimentLegend.append(item);
  }
  if (total === 0) sentimentLegend.append(el("span", "subtle", t("keywordsEmpty")));
}

function renderKeywords(data) {
  const keywords = Array.isArray(data.top_keywords) ? data.top_keywords : [];
  keywordsBlock.hidden = keywords.length === 0;
  keywordsChips.replaceChildren();
  for (const kw of keywords) {
    const node = el("span", "chip");
    node.append(document.createTextNode(kw.keyword));
    node.append(el("b", null, String(kw.count ?? "")));
    keywordsChips.append(node);
  }
}

function renderWarnings(data) {
  const warnings = Array.isArray(data.warnings) ? data.warnings : [];
  warningsBlock.hidden = warnings.length === 0;
  warningsList.replaceChildren();
  for (const w of warnings) {
    const li = el("li");
    li.append(el("span", "w-code", w.code || w.source || "warning"));
    li.append(el("span", null, w.message || JSON.stringify(w)));
    warningsList.append(li);
  }
}

function renderTabs(data) {
  if (![...tabsEl.children].some((c) => c.dataset.tab === state.activeTab)) {
    state.activeTab = "complaints";
  }
  const sections = [
    ["complaints", t("tabComplaints"), data.complaints],
    ["questions", t("tabQuestions"), data.questions],
    ["praise", t("tabPraise"), data.praise],
    ["sample_posts", t("tabPosts"), data.sample_posts],
  ];

  tabsEl.replaceChildren();
  for (const [key, label, items] of sections) {
    const tab = el("button", `tab${key === state.activeTab ? " is-active" : ""}`);
    tab.type = "button";
    tab.dataset.tab = key;
    tab.setAttribute("role", "tab");
    tab.append(document.createTextNode(label), el("span", "tab-count", String(items?.length ?? 0)));
    tab.addEventListener("click", () => {
      state.activeTab = key;
      renderTabs(data);
      renderTabPanel(data);
    });
    tabsEl.append(tab);
  }
  renderTabPanel(data);
}

function renderTabPanel(data) {
  const map = {
    complaints: data.complaints,
    questions: data.questions,
    praise: data.praise,
    sample_posts: data.sample_posts,
  };
  const items = Array.isArray(map[state.activeTab]) ? map[state.activeTab] : [];
  tabPanel.replaceChildren();

  if (items.length === 0) {
    tabPanel.append(el("p", "empty", data.total_mentions === 0 ? t("emptyAll") : t("emptySection")));
    return;
  }

  for (const item of items) {
    tabPanel.append(renderMention(item));
  }
}

function renderMention(item) {
  const node = el("article", "mention");

  const top = el("div", "mention-top");
  top.append(el("span", `src src-${esc(item.source)}`, item.source || "?"));
  if (item.sentiment) {
    const dot = el("span", `dot dot-${esc(item.sentiment)}`);
    dot.title = item.sentiment;
    top.append(dot);
  }
  if (item.date) top.append(el("span", null, fmtDate(item.date)));
  if (item.author) top.append(el("span", null, `@${item.author}`));
  if (Number(item.engagement) > 0) top.append(el("span", null, `▲ ${item.engagement}`));

  const text = el("p", "mention-text", item.text || "");
  if ((item.text || "").length > MAX_TEXT) {
    text.classList.add("clamped");
    const more = el("button", "mention-more", t("showMore"));
    more.type = "button";
    let open = false;
    more.addEventListener("click", () => {
      open = !open;
      text.classList.toggle("clamped", !open);
      more.textContent = open ? t("showLess") : t("showMore");
    });
    node.append(top, text, more);
  } else {
    node.append(top, text);
  }

  if (item.url) {
    const foot = el("div", "mention-foot");
    const link = el("a", null, `${t("openSource")} ↗`);
    link.href = item.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    foot.append(link);
    foot.append(el("span", "mention-host", hostname(item.url)));
    node.append(foot);
  }

  return node;
}

function hostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return String(url).slice(0, 40);
  }
}

/* ── Usage / receipts ─────────────────────────────────────────── */

usageBtn.addEventListener("click", loadUsage);

async function loadUsage() {
  if (!state.key) {
    usageBody.replaceChildren(el("p", "subtle", t("badgeMissingTip")));
    return;
  }
  usageBtn.disabled = true;
  usageBtn.classList.add("is-loading");
  usageBody.replaceChildren(el("p", "subtle", `${t("accountBtn")}…`));

  try {
    const headers = { "x-api-key": state.key, accept: "application/json" };
    const [usageRes, receiptsRes] = await Promise.all([
      fetch("/v1/usage", { headers }),
      fetch("/v1/receipts?limit=10", { headers }),
    ]);
    const usage = usageRes.ok ? await usageRes.json() : null;
    const receipts = receiptsRes.ok ? await receiptsRes.json() : null;

    if (!usage) {
      const payload = await usageRes.json().catch(() => null);
      throw payload?.error || { message: `HTTP ${usageRes.status}` };
    }

    state.lastUsage = { usage, receipts };
    renderUsage(state.lastUsage);
  } catch (err) {
    usageBody.replaceChildren(
      el("p", "subtle", `${t("usageError")}: ${err?.message || String(err)}`),
    );
  } finally {
    usageBtn.disabled = false;
    usageBtn.classList.remove("is-loading");
  }
}

function renderUsage({ usage, receipts }) {
  usageBody.replaceChildren();
  const grid = el("div", "usage-grid");
  const stats = [
    [t("usageRequestsToday"), String(usage.requests_today ?? 0)],
    [t("usageSpendToday"), fmtMoney(usage.spend_today_usd)],
    [t("usageSpendTotal"), fmtMoney(usage.spend_total_usd)],
    [t("usageCap"), usage.daily_cap_usd === null || usage.daily_cap_usd === undefined ? "∞" : `$${usage.daily_cap_usd}`],
    [t("usageRemaining"), usage.remaining_usd === null || usage.remaining_usd === undefined ? "∞" : fmtMoney(usage.remaining_usd)],
    [t("usageRpm"), String(usage.rate_limit_per_minute ?? "—")],
  ];
  for (const [label, value] of stats) {
    const stat = el("div", "stat");
    stat.append(el("span", null, label), el("b", null, value));
    grid.append(stat);
  }
  usageBody.append(grid);

  const list = receipts?.receipts || [];
  const wrap = el("div", "receipts");
  wrap.append(el("h3", null, `${t("usageReceipts")} (${list.length})`));
  if (list.length === 0) {
    wrap.append(el("p", "subtle", t("usageNoReceipts")));
  } else {
    const scroll = el("div", "scroll");
    const table = el("table");
    const thead = el("thead");
    const hrow = el("tr");
    for (const h of [t("thTime"), t("thProduct"), t("thSources"), t("thTotal"), t("thCost"), t("thStatus")]) {
      hrow.append(el("th", null, h));
    }
    thead.append(hrow);
    const tbody = el("tbody");
    for (const r of list) {
      const row = el("tr");
      row.append(el("td", null, fmtDateTime(r.created_at || r.createdAt || r.timestamp)));
      row.append(el("td", null, r.product || "—"));
      row.append(el("td", null, (r.sources_used || []).join(", ") || "—"));
      row.append(el("td", null, String(r.result_summary?.total_mentions ?? r.summary?.total_mentions ?? "—")));
      row.append(el("td", null, fmtMoney(r.cost_usd)));
      const status = el("td");
      const pill = el("span", `status-pill status-${esc(r.status || "ok")}`, r.status || "ok");
      status.append(pill);
      row.append(status);
      tbody.append(row);
    }
    table.append(thead, tbody);
    scroll.append(table);
    wrap.append(scroll);
  }
  usageBody.append(wrap);
}

/* ── Clipboard / download ─────────────────────────────────────── */

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.append(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

$("copyJsonBtn").addEventListener("click", async (event) => {
  if (!state.lastResponse) return;
  const ok = await copyText(JSON.stringify(state.lastResponse, null, 2));
  event.currentTarget.textContent = ok ? t("copied") : "×";
  setTimeout(() => (event.currentTarget.textContent = t("copyJson")), 1600);
});

$("downloadJsonBtn").addEventListener("click", () => {
  if (!state.lastResponse) return;
  const data = state.lastResponse;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `mentions-${String(data.product || "product").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${data.days || 90}d.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
});

/* ── Boot ─────────────────────────────────────────────────────── */

for (const btn of document.querySelectorAll(".lang-btn")) {
  btn.addEventListener("click", () => applyLang(btn.dataset.lang));
}

let initialLang = "ro";
try {
  initialLang = localStorage.getItem(LANG_KEY) || "ro";
} catch {
  /* ignore */
}

(async function boot() {
  applyLang(initialLang);
  const hadQuery = prefillFromUrl();
  await loadPublicConfig();
  if (hadQuery && productInput.value.trim()) {
    runSearch();
  }
})();
