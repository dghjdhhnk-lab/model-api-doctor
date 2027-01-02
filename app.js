const $ = id => document.getElementById(id);
const statusEl = $("status");
const output = $("output");
const copyReportButton = $("copy-report-btn");
const copyFeedback = $("copy-feedback");
const modelsButton = $("models-btn");
const chatButton = $("chat-btn");
const benchmarkButton = $("benchmark-btn");
const providerSelect = $("provider");
const baseUrlInput = $("base-url");
const providerBases = {
  openai: "https://api.openai.com/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/",
  deepseek: "https://api.deepseek.com",
  openrouter: "https://openrouter.ai/api/v1",
  groq: "https://api.groq.com/openai/v1",
  mistral: "https://api.mistral.ai/v1",
  siliconflow: "https://api.siliconflow.cn/v1"
};
providerSelect.addEventListener("change", () => {
  const base = providerBases[providerSelect.value];
  if (base) baseUrlInput.value = base;
});

function result(kind, message) {
  statusEl.className = "status " + kind;
  statusEl.textContent = kind === "good" ? "Success" : kind === "bad" ? "Needs attention" : "Working";
  output.textContent = safeDiagnostic(message);
  copyReportButton.disabled = kind === "working" || !message;
  copyFeedback.textContent = kind === "working" ? "Preparing report…" : "Ready to copy. Sensitive values are redacted.";
}

const paint = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

function buildShareReport() {
  const rawBase = $("base-url").value.trim();
  const safeBase = rawBase ? safeDiagnostic(safeUrl(rawBase)) : "Not provided";
  const provider = providerSelect.options[providerSelect.selectedIndex]?.textContent || "Custom";
  const model = $("model-id").value.trim() || "Automatic model selection";
  return [
    "MODEL API DOCTOR — SHAREABLE DIAGNOSTIC",
    "Generated: " + new Date().toLocaleString(),
    "Provider preset: " + safeDiagnostic(provider),
    "API base URL: " + safeBase,
    "Model: " + safeDiagnostic(model),
    "API key: [NOT INCLUDED]",
    "Test prompt and model response are not added as separate fields.",
    "",
    "RESULT",
    safeDiagnostic(output.textContent)
  ].join("\n");
}

copyReportButton.addEventListener("click", async () => {
  const report = buildShareReport();
  if (!report.trim() || copyReportButton.disabled) return;
  try {
    await navigator.clipboard.writeText(report);
    copyFeedback.textContent = "Copied! The redacted report is on your clipboard.";
  } catch {
    copyFeedback.textContent = "Clipboard access was blocked. Select the report text above and copy it manually.";
  }
});

const { safeUrl, safeDiagnostic: redactDiagnostic, safeCsvCell } = window.ModelApiRedaction;
const safeDiagnostic = value => redactDiagnostic(value, $("api-key").value.trim());

function settings() {
  const raw = $("base-url").value.trim();
  const key = $("api-key").value.trim();
  if (!raw) throw Error("Enter an API base URL first.");
  let parsed;
  try { parsed = new URL(raw); } catch { throw Error("The base URL is not a valid URL."); }
  if (!["http:", "https:"].includes(parsed.protocol)) throw Error("Use an http:// or https:// URL.");
  const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);
  if (parsed.protocol === "http:" && !localHosts.has(parsed.hostname)) {
    throw Error("For safety, use an HTTPS API URL. Plain HTTP can expose your API key in transit. HTTP is allowed only for localhost testing.");
  }
  if (parsed.username || parsed.password) throw Error("Do not put credentials inside the URL.");
  return { base: raw.replace(/\/+$/, ""), key };
}

function explain(e) {
  const message = safeDiagnostic(e?.message || e);
  const status = Number(e?.httpStatus || (message.match(/HTTP (\d{3})/i) || [])[1] || 0);
  let category = "Request or configuration error";
  let confidence = "The available response is not enough to identify one cause.";
  let checks = [];

  if (/failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
    category = "Network, CORS, DNS, or TLS";
    confidence = "The browser did not expose an HTTP response. This does not prove the API key is invalid.";
    checks = [
      "Confirm the API host and base URL are correct and reachable.",
      "Check whether the provider allows browser requests from this site (CORS). If not, use a provider-supported client or a trusted local proxy.",
      "Check DNS, VPN, firewall, certificate, and network connectivity."
    ];
  } else if (/timed out|aborterror/i.test(message)) {
    category = "Request timeout";
    confidence = "The endpoint did not respond within the app's 25-second limit.";
    checks = [
      "Retry once and check the provider's service status.",
      "Verify the endpoint is correct and the provider is reachable from this network.",
      "Try a smaller or less busy model if the timeout occurred during chat testing."
    ];
  } else if (/context_length_exceeded|maximum context|context window|too many tokens|prompt is too long/i.test(message)) {
    category = "Context window exceeded";
    confidence = "The prompt or conversation is larger than the model's supported context window.";
    checks = ["Reduce the prompt or attached content size.", "Choose a model with a larger context window.", "Check whether the provider counts system prompts or hidden formatting toward the limit."];
  } else if (status === 402 || /insufficient_quota|billing|credit balance|payment required|余额不足|额度已用尽/i.test(message)) {
    category = "Billing or account credits";
    confidence = "The provider appears to have rejected the request because billing, prepaid credits, or account quota needs attention.";
    checks = ["Check the provider dashboard for remaining credits and payment status.", "Confirm this API key belongs to the billed project or workspace.", "Check whether this model has a separate paid-access requirement."];
  } else if (status === 400) {
    category = "Bad request";
    confidence = "The server received the request but rejected its parameters or format.";
    checks = ["Check the endpoint's API compatibility and required request format.", "Confirm the selected model supports /chat/completions.", "Review the provider response below for the specific invalid parameter."];
  } else if (status === 401) {
    category = "Authentication rejected";
    confidence = "The server rejected the supplied credentials.";
    checks = ["Check that the API key is copied completely and belongs to this provider.", "Check whether the provider expects Bearer authentication or a provider-specific key format.", "Confirm the key is active and has not been revoked."];
  } else if (status === 403) {
    category = "Permission denied";
    confidence = "The server understood the request but refused access.";
    checks = ["Check project, model, and endpoint permissions.", "Confirm the account is allowed to use this model or region.", "Check provider billing or account restrictions."];
  } else if (status === 404) {
    category = "Endpoint or model not found";
    confidence = "The requested route or resource was not found.";
    checks = ["Check the base URL; it should normally end in /v1 and should not include /chat/completions.", "Check whether this provider uses a different models or chat endpoint.", "Verify the exact model ID returned by /models."];
  } else if (status === 405) {
    category = "HTTP method not supported";
    confidence = "The server does not accept this method on the requested route.";
    checks = ["Confirm the provider supports the OpenAI-compatible endpoint and HTTP method.", "Check that the base URL points to the API, not a website or dashboard."];
  } else if (status === 408 || status === 504) {
    category = "Gateway or server timeout";
    confidence = "The server or an upstream gateway timed out.";
    checks = ["Retry after a short wait.", "Check provider status and network stability.", "Try a smaller model or a less busy endpoint."];
  } else if (status === 413 || status === 415 || status === 422) {
    category = "Request format or size rejected";
    confidence = "The server rejected the request body, content type, or parameters.";
    checks = ["Check the provider's accepted request schema and payload limits.", "Confirm the endpoint supports JSON chat-completion requests."];
  } else if (status === 429) {
    category = "Rate limit or quota";
    confidence = "The provider is throttling the request or the account may have exhausted its quota.";
    checks = ["Wait and retry with a lower request rate.", "Check account quota, billing, and provider rate limits.", "Check whether the model has a separate usage limit."];
  } else if (status >= 500 || /503|unavailable|overload/i.test(message)) {
    category = "Provider-side error";
    confidence = "The server or an upstream service returned an error.";
    checks = ["Retry after a short wait.", "Check the provider's service status.", "If the issue persists, share the redacted provider error with the provider's support team."];
  } else if (/not a valid URL|use an https|enter an api base url/i.test(message)) {
    category = "Local configuration";
    confidence = "The URL failed local validation before a network request was sent.";
    checks = ["Enter the documented API base URL, usually ending in /v1.", "Use HTTPS for public hosts; HTTP is allowed only for localhost.", "Do not put API credentials in the URL."];
  }

  const report = [
    "DIAGNOSTIC REPORT",
    "Likely issue: " + category,
    "Assessment: " + confidence,
    "",
    "Suggested checks:",
    ...checks.map((item, index) => (index + 1) + ". " + item)
  ];
  if (e?.requestUrl) report.push("", "Request URL: " + safeUrl(e.requestUrl));
  if (e?.responseBody !== undefined) {
    report.push("", "Provider response (redacted):", safeDiagnostic(JSON.stringify(e.responseBody, null, 2)).slice(0, 1800));
  }
  report.push("", "Raw error:", message);
  return report.join("\n");
}

async function request(path, options = {}) {
  const { base, key } = settings();
  const headers = { Accept: "application/json", ...(options.headers || {}) };
  if (key) headers.Authorization = "Bearer " + key;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  let response;
  let txt;
  try {
    response = await fetch(base + path, { ...options, headers, signal: controller.signal });
    txt = await response.text();
  } catch (e) {
    if (e.name === "AbortError") {
      throw Error("Request timed out after 25 seconds: " + safeUrl(base + path) + ". The API host did not return a response in time.");
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
  let body;
  try { body = txt ? JSON.parse(txt) : {}; } catch { body = { raw: txt.slice(0, 1200) }; }
  if (!response.ok) {
    const detail = body?.error?.message || body?.message || body?.raw || response.statusText;
    const err = Error("HTTP " + response.status + ": " + detail);
    err.httpStatus = response.status;
    err.responseBody = body;
    err.requestUrl = base + path;
    throw err;
  }
  return body;
}

async function run(task) {
  modelsButton.disabled = chatButton.disabled = benchmarkButton.disabled = true;
  try { await task(); }
  catch (e) { result("bad", explain(e)); }
  finally { modelsButton.disabled = chatButton.disabled = benchmarkButton.disabled = false; }
}

function chatCandidates(models) {
  const ids = models.map(m => String(m.id || "").replace(/^models\//, "")).filter(Boolean);
  const usable = ids.filter(id => !/(embedding|embed|tts|text-to-speech|imagen|image|veo|video|aqa|live|robotics|whisper|moderation)/i.test(id));
  const preferred = [
    "gpt-4o-mini", "gpt-4.1-mini", "gpt-4o", "gpt-4.1", "o4-mini", "o3-mini",
    "gemini-flash-latest", "gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-pro", "gemini-pro-latest"
  ];
  const ranked = [
    ...preferred.filter(id => usable.includes(id)),
    ...usable.filter(id => /(^gpt-|^o[1-9]-|^gemini.*(flash|pro))/i.test(id)),
    ...usable
  ];
  return ranked.filter((id, i, all) => all.indexOf(id) === i).slice(0, 5);
}


async function streamChat(model, prompt) {
  const { base, key } = settings();
  const headers = { Accept: "text/event-stream, application/json", "Content-Type": "application/json" };
  if (key) headers.Authorization = "Bearer " + key;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  const started = performance.now();
  let response;
  let streamReader;
  try {
    response = await fetch(base + "/chat/completions", {
      method: "POST", headers, signal: controller.signal,
      body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }], stream: true })
    });
    if (!response.ok) {
      const raw = await response.text();
      let body;
      try { body = raw ? JSON.parse(raw) : {}; } catch { body = { raw: raw.slice(0, 1200) }; }
      const detail = body?.error?.message || body?.message || body?.raw || response.statusText;
      const err = Error("HTTP " + response.status + ": " + detail);
      err.httpStatus = response.status;
      err.responseBody = body;
      err.requestUrl = base + "/chat/completions";
      throw err;
    }
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("text/event-stream")) {
      const raw = await response.text();
      let body;
      try { body = raw ? JSON.parse(raw) : {}; } catch { body = { raw }; }
      const answer = body?.choices?.[0]?.message?.content;
      return { answer: typeof answer === "string" ? answer : "", elapsed: performance.now() - started, ttft: null, streaming: false };
    }
    if (!response.body) throw Error("The server declared an event stream but the browser could not read its response body.");
    const reader = response.body.getReader();
    streamReader = reader;
    const decoder = new TextDecoder();
    let pending = "";
    let eventLines = [];
    let eventType = "message";
    let answer = "";
    let ttft = null;
    let finishReason = null;
    let sawDoneMarker = false;
    let done = false;
    // Track whether the reader reached EOF so error paths cancel the stream.
    let streamFinished = false;
    const dispatchEvent = () => {
      const data = eventLines
        .filter(line => line.startsWith("data:"))
        .map(line => line.slice(5).replace(/^ /, ""))
        .join("\n");
      const type = eventType;
      eventLines = [];
      eventType = "message";
      if (!data) return;
      if (data === "[DONE]") { sawDoneMarker = true; return; }
      let chunk;
      try { chunk = JSON.parse(data); } catch {
        if (type === "error") throw Error("The provider sent an unreadable streaming error event.");
        return;
      }
      if (type === "error" || chunk?.error) {
        const detail = chunk?.error?.message || chunk?.message || data;
        const err = Error("Streaming provider error: " + detail);
        err.responseBody = chunk;
        throw err;
      }
      const choice = chunk?.choices?.[0];
      if (choice?.finish_reason) finishReason = choice.finish_reason;
      const delta = choice?.delta?.content;
      const piece = typeof delta === "string" ? delta :
        Array.isArray(delta) ? delta.map(part => typeof part === "string" ? part : part?.text || "").join("") : "";
      if (piece) {
        if (ttft === null) ttft = performance.now() - started;
        answer += piece;
      }
    };
    const processLine = line => {
      if (line === "") dispatchEvent();
      else if (line.startsWith("event:")) eventType = line.slice(6).trim() || "message";
      else if (!line.startsWith(":")) eventLines.push(line);
    };
    while (!done) {
      const part = await reader.read();
      pending += decoder.decode(part.value || new Uint8Array(), { stream: !part.done });
      let lineStart = 0;
      for (let i = 0; i < pending.length; i++) {
        const char = pending[i];
        if (char !== "\r" && char !== "\n") continue;
        // A CR at the end of a network chunk may be the first half of CRLF.
        if (char === "\r" && i === pending.length - 1 && !part.done) break;
        processLine(pending.slice(lineStart, i));
        if (char === "\r" && pending[i + 1] === "\n") i++;
        lineStart = i + 1;
      }
      pending = pending.slice(lineStart);
      done = part.done;
    }
    streamFinished = true;
    if (pending) processLine(pending);
    dispatchEvent();
    if (!sawDoneMarker && !finishReason) {
      const incompleteError = Error("The provider closed the event stream without a [DONE] marker or finish_reason; the response may be incomplete.");
      incompleteError.failureType = "incomplete_stream";
      throw incompleteError;
    }
    return { answer, elapsed: performance.now() - started, ttft, streaming: true, complete: true, finishReason };
  } catch (e) {
    if (e.name === "AbortError") {
      const timeoutError = Error("Streaming request timed out after 25 seconds: " + safeUrl(base + "/chat/completions"));
      timeoutError.failureType = "timeout";
      timeoutError.cause = e;
      throw timeoutError;
    }
    throw e;
  } finally {
    clearTimeout(timer);
    if (streamReader) {
      if (!streamFinished) {
        try { await streamReader.cancel(); } catch {}
      }
      try { streamReader.releaseLock(); } catch {}
    }
  }
}

function benchmarkFailure(e) {
  const status = Number(e?.httpStatus || 0);
  const body = e?.responseBody || {};
  const detail = body?.error || body;
  const code = String(detail?.code || detail?.status || "");
  const message = String(detail?.message || body?.message || e?.message || "Unknown error");
  let category = "Request failed";
  let advice = "Check the provider response and model documentation.";
  if (e?.failureType === "timeout" || /timed out|timeout|超时/i.test(message) || e?.name === "AbortError") {
    category = "Request timed out";
    advice = "No response completed within 25 seconds. Check provider load and network conditions; retry later or test another model.";
  } else if (status === 404) {
    category = "Model or route not found";
    advice = "Confirm this exact model ID is available on the selected API endpoint and supports chat completions.";
  } else if (status === 429) {
    category = "Rate limit or quota";
    advice = "Check rate limits, billing, and model-specific quotas. This error is not retried automatically.";
  } else if (status === 503) {
    category = "Provider temporarily unavailable";
    advice = "The provider or an upstream service is temporarily unavailable. One retry is attempted.";
  } else if (status === 401 || status === 403) {
    category = "Authentication or permission";
    advice = "Check API key validity, project permissions, and model access.";
  } else if (status === 402 || /insufficient_quota|billing|credit balance|payment required/i.test(message)) {
    category = "Billing or credits";
    advice = "Check account balance, billing status, and project quota.";
  } else if (status >= 500) {
    category = "Provider-side server error";
    advice = "Check provider status and retry later if the problem persists.";
  }
  const usefulMessage = message.trim() && !/^HTTP \d+:?\s*$/.test(message) ? message : "The provider did not include an explanatory error message.";
  const providerDetail = safeDiagnostic(JSON.stringify({ code: code || undefined, message: usefulMessage }, null, 2)).slice(0, 420);
  return { status, category, advice, providerDetail };
}


const HISTORY_KEY = "model-api-doctor-benchmark-history-v1";
const HISTORY_LIMIT = 200;

function readBenchmarkHistory() {
  try {
    const rows = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    if (!Array.isArray(rows)) return [];
    return rows.filter(row =>
      row && typeof row.model === "string" && row.model.trim().length > 0 &&
      typeof row.timestamp === "string" && row.timestamp.length <= 64 &&
      Number.isFinite(Date.parse(row.timestamp)) && typeof row.ok === "boolean"
    ).slice(-HISTORY_LIMIT).map(row => {
      const boundedNumber = value =>
        Number.isFinite(value) && value >= 0 && value <= 86_400_000 ? Math.round(value) : null;
      return {
        timestamp: row.timestamp,
        provider: typeof row.provider === "string" && row.provider.trim()
          ? row.provider.trim().slice(0, 80) : "custom",
        model: row.model.trim().slice(0, 160),
        ok: row.ok,
        category: typeof row.category === "string" && row.category.trim()
          ? row.category.trim().slice(0, 100) : (row.ok ? "Success" : "Failed"),
        ttftMs: row.ok ? boundedNumber(row.ttftMs) : null,
        elapsedMs: boundedNumber(row.elapsedMs)
      };
    });
  } catch { return []; }
}

function saveBenchmarkHistory(results) {
  const provider = $("provider").value || "custom";
  const now = new Date().toISOString();
  const additions = results.map(row => ({
    timestamp: now, provider, model: String(row.model).slice(0, 160), ok: Boolean(row.ok),
    category: row.ok ? (row.streaming ? "Streaming" : "Non-streaming") : String(row.category || "Failed").slice(0, 100),
    ttftMs: row.ok && row.streaming && Number.isFinite(row.ttft) ? Math.round(row.ttft) : null,
    elapsedMs: row.ok && Number.isFinite(row.elapsed) ? Math.round(row.elapsed) : null
  }));
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify([...readBenchmarkHistory(), ...additions].slice(-HISTORY_LIMIT)));
    renderBenchmarkHistory();
  } catch {
    const note = $("history-note");
    if (note) note.textContent = "Browser storage is unavailable or full. This run was not saved.";
  }
}

function renderBenchmarkHistory() {
  const select = $("history-model"), tableBody = $("history-rows"), note = $("history-note"), canvas = $("history-chart");
  if (!select || !tableBody || !note || !canvas) return;
  const rows = readBenchmarkHistory(), previous = select.value;
  renderStabilityOverview(rows);
  const models = [...new Set(rows.map(row => row.model))].sort();
  select.replaceChildren();
  const all = document.createElement("option"); all.value = "__all__"; all.textContent = "All models"; select.append(all);
  for (const model of models) { const option = document.createElement("option"); option.value = model; option.textContent = model; select.append(option); }
  select.value = models.includes(previous) ? previous : (models[0] || "__all__");
  const filtered = rows.filter(row => select.value === "__all__" || row.model === select.value);
  const points = filtered.filter(row => row.ok && Number.isFinite(row.ttftMs)).slice(-30);
  drawHistoryChart(canvas, points);
  const healthCanvas = $("health-chart");
  if (healthCanvas) drawHealthHistoryChart(healthCanvas, filtered);
  tableBody.replaceChildren();
  for (const row of filtered.slice(-12).reverse()) {
    const tr = document.createElement("tr");
    const values = [new Date(row.timestamp).toLocaleString(), row.model, row.ok ? "Success" : row.category,
      row.ttftMs === null ? "—" : (row.ttftMs / 1000).toFixed(2) + " s",
      row.elapsedMs === null ? "—" : (row.elapsedMs / 1000).toFixed(2) + " s"];
    for (const value of values) { const td = document.createElement("td"); td.textContent = value; tr.append(td); }
    tableBody.append(tr);
  }
  note.textContent = rows.length
    ? rows.length + " result(s) saved on this device only. Up to " + HISTORY_LIMIT + " model results are retained; API keys, prompts, and response text are never saved."
    : "No history yet. Run “Benchmark models + TTFT” to start tracking performance.";
}

function renderStabilityOverview(rows) {
  const body = $("stability-rows");
  if (!body) return;
  body.replaceChildren();
  const groups = new Map();
  for (const row of rows) {
    const provider = String(row.provider || "custom");
    const key = provider + "\\u0000" + row.model;
    if (!groups.has(key)) groups.set(key, { provider, model: row.model, total: 0, successes: 0, ttfts: [] });
    const group = groups.get(key);
    group.total++;
    if (row.ok) {
      group.successes++;
      if (Number.isFinite(row.ttftMs)) group.ttfts.push(row.ttftMs);
    }
  }
  const summaries = [...groups.values()].sort((a, b) =>
    (b.successes / b.total) - (a.successes / a.total) || b.total - a.total || a.model.localeCompare(b.model));
  for (const item of summaries) {
    const tr = document.createElement("tr");
    const rate = Math.round(item.successes / item.total * 100);
    const sorted = item.ttfts.slice().sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    const median = sorted.length ? (sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2) : null;
    const latencyScore = median === null ? null : Math.max(0, Math.min(100, Math.round((1 - median / 3000) * 100)));
    const healthScore = item.total >= 3 && median !== null ? Math.round(rate * 0.7 + latencyScore * 0.3) : null;
    const values = [item.provider, item.model, item.total >= 3 ? rate + "%" : "Provisional · " + rate + "%",
      healthScore === null ? "Provisional" : healthScore + "/100", item.total, median === null ? "—" : (median / 1000).toFixed(2) + " s"];
    for (const value of values) { const td = document.createElement("td"); td.textContent = value; tr.append(td); }
    body.append(tr);
  }
  const note = $("stability-note");
  if (note) note.textContent = summaries.length
    ? "Grouped by provider and model. Health score = 70% observed success rate + 30% latency score; latency score decreases linearly from 100 at 0 ms to 0 at 3000 ms TTFT. A score is shown only after at least 3 runs and a successful streaming TTFT sample. Median TTFT uses successful streaming runs only. This is a local heuristic, not a provider rating."
    : "Run benchmarks to build a local stability comparison. No API requests are made by this summary.";
}


function drawHealthHistoryChart(canvas, rows) {
  const width = Math.max(300, canvas.clientWidth || 300), height = 220, ratio = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); canvas.style.height = height + "px";
  const ctx = canvas.getContext("2d"); if (!ctx) return; ctx.scale(ratio, ratio); ctx.clearRect(0, 0, width, height);
  const ordered = rows.slice().sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  const history = [], points = [];
  for (const row of ordered) {
    history.push(row);
    if (history.length < 3) continue;
    const ttfts = history.filter(item => item.ok && Number.isFinite(item.ttftMs)).map(item => item.ttftMs).sort((a, b) => a - b);
    if (!ttfts.length) continue;
    const successes = history.filter(item => item.ok).length;
    const middle = Math.floor(ttfts.length / 2);
    const median = ttfts.length % 2 ? ttfts[middle] : (ttfts[middle - 1] + ttfts[middle]) / 2;
    const latencyScore = Math.max(0, Math.min(100, Math.round((1 - median / 3000) * 100)));
    points.push({ score: Math.round(successes / history.length * 70 + latencyScore * 0.3), timestamp: row.timestamp });
  }
  const left = 42, right = 14, top = 18, bottom = 34, plotW = width - left - right, plotH = height - top - bottom;
  ctx.font = "12px system-ui, sans-serif"; ctx.fillStyle = "#a5b0c8"; ctx.strokeStyle = "#34415d"; ctx.lineWidth = 1;
  if (!points.length) {
    const message = "至少需要 3 次测试，并且包含成功的流式 TTFT 样本。";
    const maxWidth = width - left - right, lines = []; let line = "";
    for (const char of message) {
      const candidate = line + char;
      if (line && ctx.measureText(candidate).width > maxWidth) { lines.push(line); line = char; }
      else line = candidate;
    }
    if (line) lines.push(line);
    const lineHeight = 18, startY = height / 2 - (lines.length - 1) * lineHeight / 2;
    lines.forEach((text, index) => ctx.fillText(text, left, startY + index * lineHeight));
    return;
  }
  for (let tick = 0; tick <= 4; tick++) {
    const score = 100 - tick * 25, y = top + plotH * tick / 4;
    ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(width - right, y); ctx.stroke(); ctx.fillText(String(score), 8, y + 4);
  }
  ctx.strokeStyle = "#8b9cff"; ctx.fillStyle = "#8b9cff"; ctx.lineWidth = 2; ctx.beginPath();
  points.forEach((point, index) => {
    const x = points.length === 1 ? left + plotW / 2 : left + plotW * index / (points.length - 1);
    const y = top + plotH * (1 - point.score / 100);
    if (index === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  points.forEach((point, index) => {
    const x = points.length === 1 ? left + plotW / 2 : left + plotW * index / (points.length - 1);
    const y = top + plotH * (1 - point.score / 100);
    ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#dce3ff"; ctx.textAlign = x > width - 64 ? "right" : "left";
    ctx.fillText(point.score + "/100", x + (x > width - 64 ? -7 : 7), Math.max(top + 12, y - 9));
    ctx.fillStyle = "#8b9cff";
  });
  ctx.fillStyle = "#a5b0c8"; ctx.textAlign = "left";
  const dateLabel = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"});
  };
  if (points.length === 1) {
    ctx.fillText(dateLabel(points[0].timestamp), left + plotW / 2 - 18, height - 8);
  } else {
    ctx.fillText(dateLabel(points[0].timestamp), left, height - 8);
    const lastLabel = dateLabel(points[points.length - 1].timestamp);
    ctx.textAlign = "right"; ctx.fillText(lastLabel, width - right, height - 8);
  }
}

function drawHistoryChart(canvas, points) {
  const width = Math.max(300, canvas.clientWidth || 300), height = 220, ratio = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); canvas.style.height = height + "px";
  const ctx = canvas.getContext("2d"); if (!ctx) return; ctx.scale(ratio, ratio); ctx.clearRect(0, 0, width, height);
  const left = 48, right = 14, top = 18, bottom = 34, plotW = width - left - right, plotH = height - top - bottom;
  ctx.font = "12px system-ui, sans-serif"; ctx.fillStyle = "#a5b0c8"; ctx.strokeStyle = "#34415d"; ctx.lineWidth = 1;
  if (!points.length) { ctx.fillText("No successful TTFT measurements yet", left, height / 2); return; }
  const max = Math.max(1, ...points.map(point => point.ttftMs)) * 1.15;
  for (let tick = 0; tick <= 4; tick++) { const y = top + plotH * tick / 4; ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(width - right, y); ctx.stroke(); ctx.fillText((max * (1 - tick / 4) / 1000).toFixed(1) + "s", 4, y + 4); }
  ctx.strokeStyle = "#8b9cff"; ctx.fillStyle = "#8b9cff"; ctx.lineWidth = 2; ctx.beginPath();
  points.forEach((point, index) => { const x = points.length === 1 ? left + plotW / 2 : left + plotW * index / (points.length - 1); const y = top + plotH * (1 - point.ttftMs / max); if (index === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
  ctx.stroke();
  points.forEach((point, index) => { const x = points.length === 1 ? left + plotW / 2 : left + plotW * index / (points.length - 1); const y = top + plotH * (1 - point.ttftMs / max); ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill(); });
  ctx.fillStyle = "#a5b0c8"; ctx.fillText("Older", left, height - 8); ctx.fillText("Newer", width - right - 38, height - 8);
}

$("history-model")?.addEventListener("change", renderBenchmarkHistory);
$("history-clear-btn")?.addEventListener("click", () => {
  if (!window.confirm("Clear all locally saved benchmark history on this device?")) return;
  try { localStorage.removeItem(HISTORY_KEY); } catch {}
  renderBenchmarkHistory();
});
$("history-export-btn")?.addEventListener("click", () => {
  const rows = readBenchmarkHistory(), header = ["timestamp","provider","model","success","category","ttft_ms","full_response_ms"];
  const csv = [header, ...rows.map(row => [row.timestamp,row.provider,row.model,row.ok,row.category,row.ttftMs ?? "",row.elapsedMs ?? ""])]
    .map(row => row.map(safeCsvCell).join(",")).join("\n");
  const blob = new Blob([csv], {type:"text/csv;charset=utf-8"}), url = URL.createObjectURL(blob);
  const link = document.createElement("a"); link.href = url; link.download = "model-api-doctor-history.csv"; link.click(); URL.revokeObjectURL(url);
});

async function benchmarkModels() {
  result("working", "Step 1/2: retrieving available models…");
  await paint();
  const modelsStarted = performance.now();
  const listing = await request("/models");
  const modelsElapsed = performance.now() - modelsStarted;
  const models = Array.isArray(listing.data) ? listing.data : [];
  const customModel = $("model-id").value.trim();
  const candidates = (customModel ? [customModel] : chatCandidates(models)).slice(0, 5);
  if (!candidates.length) throw Error("The /models endpoint returned no suitable chat model. Enter a model ID manually or check the provider's model list.");
  const prompt = $("test-prompt").value.trim() || "Reply with exactly the word OK. Do not add anything else.";
  const results = [];
  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    result("working", "Step 2/2: streaming test " + (i + 1) + "/" + candidates.length + " — " + model);
    await paint();
    let measured;
    let error;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        measured = await streamChat(model, prompt);
        error = null;
        break;
      } catch (e) {
        error = e;
        if (Number(e?.httpStatus) !== 503 || attempt === 1) break;
        result("working", model + " returned HTTP 503. Retrying once…");
        await paint();
        await new Promise(resolve => setTimeout(resolve, 900));
      }
    }
    if (error) {
      const failure = benchmarkFailure(error);
      results.push({ model, ok: false, status: failure.status, category: failure.category, advice: failure.advice, detail: failure.providerDetail });
    } else if (!measured.answer.trim()) {
      results.push({ model, ok: false, category: "Empty model response", advice: "The request was accepted, but no non-empty text delta arrived.", detail: "" });
    } else if (!measured.streaming) {
      results.push({ model, ok: true, streaming: false, elapsed: measured.elapsed, answer: measured.answer });
    } else {
      results.push({ model, ok: true, streaming: true, ttft: measured.ttft, elapsed: measured.elapsed });
    }
  }
  saveBenchmarkHistory(results);
  const passed = results.filter(row => row.ok).length;
  const ranked = results.filter(row => row.ok && row.streaming && row.ttft !== null)
    .sort((x, y) => x.ttft - y.ttft);
  const lines = results.map(row => {
    if (!row.ok) return "✗ " + row.model + " — " + row.category +
      (row.status ? " (HTTP " + row.status + ")" : "") +
      "\n  Advice: " + row.advice +
      (row.detail ? "\n  Provider detail: " + row.detail.replace(/\s+/g, " ") : "");
    if (!row.streaming) return "! " + row.model + " — chat works (" + (row.elapsed / 1000).toFixed(2) + " s), but no event stream was returned; TTFT unavailable.";
    return "✓ " + row.model + " — TTFT " + (row.ttft === null ? "not observed" : (row.ttft / 1000).toFixed(2) + " s") +
      " · full response " + (row.elapsed / 1000).toFixed(2) + " s";
  });
  const rankingLines = ranked.length
    ? ranked.map((row, index) => (index + 1) + ". " + row.model + " — " + (row.ttft / 1000).toFixed(2) + " s TTFT").join("\n")
    : "No successful streaming model produced a measurable TTFT.";
  const report = [
    "MULTI-MODEL STREAMING & COMPATIBILITY CHECK",
    "Models endpoint: OK (" + models.length + " model(s), " + (modelsElapsed / 1000).toFixed(2) + " s)",
    "Models tested: " + candidates.length + " (maximum 5 per run)",
    "Chat/streaming checks passed or partially passed: " + passed + "/" + candidates.length,
    "Automatic retry: HTTP 503 only, at most once per model; HTTP 404 and 429 are not retried.",
    "",
    "TTFT LEADERBOARD (this run; fastest first)",
    rankingLines,
    "",
    "MODEL DETAILS",
    ...lines,
    "",
    "TTFT is measured from sending the streaming request until the first non-empty content delta arrives.",
    "Full response time is measured until the HTTP stream ends. These are browser-observed timings and include network latency.",
    "A successful streaming check confirms this tested model accepted the OpenAI-compatible streaming chat format; it does not certify every optional API parameter."
  ];
  result(passed ? "good" : "bad", report.join("\n"));
}

modelsButton.addEventListener("click", () => run(async () => {
  result("working", "Retrieving the model list… (maximum 25 seconds)");
  await paint();
  const data = await request("/models");
  const models = Array.isArray(data.data) ? data.data : [];
  result("good", models.length
    ? "Connection successful. Found " + models.length + " model(s):\n\n" + models.map(m => "• " + (m.id || JSON.stringify(m))).join("\n")
    : "Endpoint responded, but no models were found in the expected data[] field.\n\n" + JSON.stringify(data, null, 2).slice(0, 2200));
}));

chatButton.addEventListener("click", () => run(async () => {
  result("working", "Step 1/2: retrieving the model list… (maximum 25 seconds)");
  await paint();
  const modelsStarted = performance.now();
  const listing = await request("/models");
  const modelsElapsed = performance.now() - modelsStarted;
  const models = Array.isArray(listing.data) ? listing.data : [];
  const customModel = $("model-id").value.trim();
  const candidates = customModel ? [customModel] : chatCandidates(models);
  if (!candidates.length) throw Error("The /models endpoint returned no suitable chat model. Enter a model ID manually or check the provider's model list.");

  const prompt = $("test-prompt").value.trim() || "Reply with exactly the word OK. Do not add anything else.";
  let data;
  let model;
  let chatElapsed = 0;
  for (let i = 0; i < candidates.length; i++) {
    model = candidates[i];
    result("working", "Step 2/2: testing " + model + " (attempt " + (i + 1) + "/" + candidates.length + ")… maximum 25 seconds");
    await paint();
    try {
      const chatStarted = performance.now();
      data = await request("/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
        })
      });
      chatElapsed = performance.now() - chatStarted;
      break;
    } catch (e) {
      const retryable = e.httpStatus === 503 || /timed out after 25 seconds/i.test(String(e.message || ""));
      if (!retryable || i === candidates.length - 1) {
        e.message = "Chat test failed using model " + model + ". " + e.message;
        throw e;
      }
      const reason = e.httpStatus === 503 ? "temporarily busy (HTTP 503)" : "did not respond within 25 seconds";
      result("working", model + " " + reason + ". Trying another available model…");
      await paint();
    }
  }

  const choice = data?.choices?.[0];
  const message = choice?.message;
  let answer = message?.content;
  if (Array.isArray(answer)) {
    answer = answer.map(part => typeof part === "string" ? part : part?.text || "").join("");
  }
  if (typeof answer !== "string" || !answer.trim()) {
    const reason = choice?.finish_reason || "not provided";
    throw Error("The API accepted the chat request, but the model returned no text. Finish reason: " + reason +
      ". Try another model or check the provider's output-token settings.\n\nRaw response:\n" + JSON.stringify(data, null, 2).slice(0, 1800));
  }

  const usage = data?.usage;
  const usageText = usage
    ? "\nToken usage: " + (usage.prompt_tokens ?? "?") + " prompt / " +
      (usage.completion_tokens ?? "?") + " completion / " + (usage.total_tokens ?? "?") + " total"
    : "";
  result("good", "Chat request successful!\n\nTested model: " + (data.model || model) +
    "\nModel reply: " + answer.trim() + usageText +
    "\n\nResponse timing:\n• Model list: " + (modelsElapsed / 1000).toFixed(2) + " s" +
    "\n• Chat response: " + (chatElapsed / 1000).toFixed(2) + " s" +
    "\n• Total test: " + ((modelsElapsed + chatElapsed) / 1000).toFixed(2) + " s" +
    "\n\nTiming measures the full HTTP response, not first-token latency. HTTP request completed successfully.");
}));

benchmarkButton.addEventListener("click", () => run(benchmarkModels));

renderBenchmarkHistory();
window.addEventListener("resize", renderBenchmarkHistory);
