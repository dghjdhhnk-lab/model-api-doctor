import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const html = readFileSync("index.html", "utf8");
const js = readFileSync("app.js", "utf8");

const requiredIds = ["provider", "base-url", "api-key", "model-id", "test-prompt", "models-btn", "chat-btn", "benchmark-btn", "status", "output", "copy-report-btn", "copy-feedback"];
for (const id of requiredIds) {
  assert.match(html, new RegExp(`id=["']${id}["']`), `index.html is missing #${id}`);
}

assert.match(html, /id=["']api-key["'][^>]*type=["']password["']/i,
  "API key input must be a password field");
assert.match(js, /function safeUrl\s*\(/, "URL redaction helper is missing");
assert.match(js, /function safeDiagnostic\s*\(/, "diagnostic redaction helper is missing");
assert.match(js, /AbortController/, "requests should support cancellation and timeout");
assert.match(js, /25_?000|25000/, "request timeout should remain configured");
assert.match(js, /const HISTORY_KEY = "model-api-doctor-benchmark-history-v1"/, "dedicated benchmark history store is missing");
assert.ok(!js.includes("sessionStorage."), "sessionStorage must not be used for credentials");
assert.ok(!js.includes('localStorage.setItem("api-key"'), "API keys must never be written to local storage");

for (const provider of ["openai", "gemini", "deepseek", "openrouter", "groq", "mistral", "siliconflow"]) {
  assert.ok(html.includes('<option value="' + provider + '">'), "missing provider preset: " + provider);
  assert.ok(js.includes(provider + ': "https://'), "missing provider base URL: " + provider);
}

assert.match(js, /DIAGNOSTIC REPORT/, "structured diagnostic report is missing");
for (const category of ["Network, CORS, DNS, or TLS", "Authentication rejected", "Permission denied", "Endpoint or model not found", "Rate limit or quota", "Provider-side error"]) {
  assert.ok(js.includes(category), "missing diagnostic category: " + category);
}
assert.match(js, /does not prove the API key is invalid/, "network errors must not be misreported as invalid keys");
assert.ok(js.includes("Provider response (redacted):"), "provider diagnostic output should be marked as redacted");
assert.ok(js.includes("navigator.clipboard.writeText(report)"), "copy report action must use the clipboard API");
assert.ok(js.includes("const report = safeDiagnostic(output.textContent)"), "copied report must be redacted");
assert.ok(js.includes('copyReportButton.disabled = kind === "working"'), "copy must be disabled while a test is running");
assert.ok(js.includes('const customModel = $("model-id").value.trim()'), "custom model ID must override automatic model selection");
assert.ok(js.includes('const prompt = $("test-prompt").value.trim()'), "custom test prompt must be supported");
assert.ok(js.includes("performance.now()"), "response timing must use a monotonic clock");
assert.ok(js.includes("not first-token latency"), "timing report must explain that it is not TTFT");

console.log("Smoke checks passed.");

assert.match(js, /async function streamChat\s*\(/, "streaming chat benchmark is missing");
assert.match(js, /stream:\s*true/, "benchmark must request streaming responses");
assert.match(js, /TTFT/, "benchmark must report first-token latency");
assert.match(js, /slice\(0, 5\)/, "automatic benchmark should be capped at five models");
assert.match(html, /Benchmark models \+ TTFT/, "benchmark control is missing");

assert.match(js, /function benchmarkFailure\s*\(/, "structured benchmark error diagnosis is missing");
assert.match(js, /HTTP 503 only, at most once per model/, "benchmark should document bounded 503 retry behavior");
assert.match(js, /TTFT LEADERBOARD/, "benchmark should show a TTFT leaderboard");
assert.match(js, /Rate limit or quota/, "benchmark should distinguish rate limits and quota errors");

assert.match(js, /category = "Request timed out"/, "timeouts should have a dedicated diagnosis");
assert.match(js, /No response completed within 25 seconds/, "timeout advice should explain the benchmark timeout");
assert.match(js, /did not include an explanatory error message/, "empty provider error bodies should be explained");

assert.match(js, /timeoutError\.failureType = "timeout"/, "stream timeout should carry an explicit failure type");
assert.match(js, /e\?\.failureType === "timeout"/, "benchmark should classify explicit timeout failures");

for (const id of ["history-model","history-chart","health-chart","history-rows","history-note","history-export-btn","history-clear-btn"]) assert.ok(html.includes(`id="${id}"`), "history UI is missing #" + id);
assert.ok(js.includes('const HISTORY_KEY = "model-api-doctor-benchmark-history-v1"'), "local benchmark history key is missing");
assert.ok(js.includes("function saveBenchmarkHistory("), "benchmark history persistence is missing");
assert.ok(js.includes("function drawHistoryChart("), "TTFT trend chart is missing");
assert.ok(js.includes('ctx.fillText(point.score + "/100"'), "health trend should label each score");
assert.ok(js.includes("dateLabel(points[0].timestamp)"), "health trend should show time labels");
assert.ok(js.includes("localStorage.setItem(HISTORY_KEY"), "history should be stored locally");
assert.ok(js.includes("model-api-doctor-history.csv"), "history CSV export is missing");
assert.ok(js.includes("API keys, prompts, and response text are never saved"), "history privacy notice is missing");

assert.ok(html.includes('id="stability-rows"'), "stability comparison table is missing");
assert.ok(html.includes('id="stability-note"'), "stability explanation is missing");
assert.match(js, /function renderStabilityOverview\s*\(/, "local stability summary is missing");
assert.match(js, /at least 3 runs/i, "stability score must disclose its minimum sample threshold");
assert.match(js, /Median TTFT/, "provider/model comparison should report median TTFT");
assert.match(js, /healthScore = item.total >= 3/, "health score must require at least three runs");
assert.match(js, /rate \* 0\.7 \+ latencyScore \* 0\.3/, "health score must use documented success and latency weights");
assert.ok(html.includes("<th>Health</th>"), "health score column is missing");

assert.ok(js.includes("function buildShareReport()"), "shareable AI/support report builder is missing");
assert.ok(js.includes("API key: [NOT INCLUDED]"), "shareable report must explicitly exclude API keys");
assert.ok(js.includes("Provider preset:"), "shareable report should include provider context");
assert.ok(js.includes("API base URL:"), "shareable report should include a redacted endpoint context");
