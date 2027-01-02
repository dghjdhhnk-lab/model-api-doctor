import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";

const html = readFileSync("index.html", "utf8");
const js = readFileSync("app.js", "utf8");
const redactionSource = readFileSync("redaction.js", "utf8");
const redactionContext = { URL, URLSearchParams };
vm.runInNewContext(redactionSource, redactionContext);
const { safeUrl, safeDiagnostic, safeCsvCell } = redactionContext.ModelApiRedaction;

const historyStart = js.indexOf("function readBenchmarkHistory()");
const historyEnd = js.indexOf("\n\nfunction saveBenchmarkHistory", historyStart);
assert.ok(historyStart >= 0 && historyEnd > historyStart, "benchmark history reader is missing");
const historySource = js.slice(historyStart, historyEnd);
let storedHistory = "[]";
const historyContext = {
  HISTORY_KEY: "history",
  HISTORY_LIMIT: 200,
  localStorage: { getItem: () => storedHistory },
  Date, JSON, Number, Array, String
};
vm.runInNewContext(historySource + "\nthis.readBenchmarkHistory = readBenchmarkHistory;", historyContext);
storedHistory = JSON.stringify([
  { timestamp: "2027-01-02T00:00:00.000Z", model: " legacy-model ", ok: true },
  { timestamp: "not-a-date", model: "bad-time", ok: true },
  { timestamp: "2027-01-02T00:00:00.000Z", model: "bad-number", ok: true, ttftMs: -1, elapsedMs: 999999999 },
  { timestamp: "2027-01-02T00:00:00.000Z", model: "x".repeat(300), ok: false, provider: "p".repeat(120), category: "c".repeat(120) },
  { timestamp: "2027-01-02T00:00:00.000Z", model: "", ok: true }
]);
const normalizedHistory = historyContext.readBenchmarkHistory();
assert.equal(normalizedHistory.length, 3, "invalid timestamps and empty model names must be discarded");
assert.equal(normalizedHistory[0].provider, "custom", "legacy entries without providers should remain compatible");
assert.equal(normalizedHistory[0].ttftMs, null, "missing TTFT should normalize to null");
assert.equal(normalizedHistory[1].ttftMs, null, "negative timings must be discarded");
assert.equal(normalizedHistory[1].elapsedMs, null, "unbounded timings must be discarded");
assert.equal(normalizedHistory[2].model.length, 160, "stored model names must be bounded");
assert.equal(normalizedHistory[2].provider.length, 80, "stored provider names must be bounded");
assert.equal(normalizedHistory[2].category.length, 100, "stored categories must be bounded");

const requiredIds = ["provider", "base-url", "api-key", "model-id", "test-prompt", "models-btn", "chat-btn", "benchmark-btn", "status", "output", "copy-report-btn", "copy-feedback"];
assert.match(html, /Suggested order[\s\S]*Check models[\s\S]*Test a chat request[\s\S]*benchmark streaming/, "first-run guidance must explain the recommended testing sequence");
for (const id of requiredIds) {
  assert.match(html, new RegExp(`id=["']${id}["']`), `index.html is missing #${id}`);
}

assert.match(html, /id=["']api-key["'][^>]*type=["']password["']/i,
  "API key input must be a password field");
assert.match(js, /window\.ModelApiRedaction/, "app must load the tested redaction helpers");
assert.match(html, /redaction\.js\?v=/, "redaction helper script must load before the app");
assert.match(redactionSource, /function safeUrl\s*\(/, "URL redaction helper is missing");
assert.match(redactionSource, /function safeDiagnostic\s*\(/, "diagnostic redaction helper is missing");
const dummyGeminiKey = "AIzaSyDUMMYabcdefghijklmnopqrstuvwxyz123456";
const redactedUrl = safeUrl("https://generativelanguage.googleapis.com/v1beta/openai?key=" + dummyGeminiKey);
assert.ok(!redactedUrl.includes(dummyGeminiKey), "Gemini key query parameter must be redacted");
assert.match(redactedUrl, /key=%5BREDACTED%5D/, "Gemini key placeholder must remain visible");
const dummyBearer = "sk-dummySecretValue123456789";
const samples = [
  "Authorization: Bearer " + dummyBearer,
  "x-api-key: " + dummyBearer,
  '{"api_key":"' + dummyBearer + '","message":"bad request"}',
  '{"Authorization":"Bearer arbitrary-secret-value","x-api-key":"another-arbitrary-secret","api_key":"third-arbitrary-secret"}',
  "https://example.test/path?access_token=" + dummyBearer,
  "Google error page mentions " + dummyGeminiKey,
  "GitHub token ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456"
];
for (const sample of samples) {
  const cleaned = safeDiagnostic(sample, "user-entered-secret");
  assert.ok(!cleaned.includes(dummyBearer), "bearer/API token must be redacted");
  assert.ok(!cleaned.includes(dummyGeminiKey), "Google API key must be redacted");
  assert.ok(!cleaned.includes("arbitrary-secret-value"), "quoted JSON authorization values must be redacted");
  assert.ok(!cleaned.includes("another-arbitrary-secret"), "quoted JSON x-api-key values must be redacted");
  assert.ok(!cleaned.includes("third-arbitrary-secret"), "quoted JSON api_key values must be redacted");
  assert.ok(!cleaned.includes("ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456"), "GitHub-style token must be redacted");
}
assert.ok(safeDiagnostic("user-entered-secret", "user-entered-secret").includes("[REDACTED API KEY]"),
  "the currently entered API key must be redacted");
assert.match(js, /AbortController/, "requests should support cancellation and timeout");
assert.match(js, /25_?000|25000/, "request timeout should remain configured");
assert.match(js, /const HISTORY_KEY = "model-api-doctor-benchmark-history-v1"/, "dedicated benchmark history store is missing");
assert.ok(!js.includes("sessionStorage."), "sessionStorage must not be used for credentials");
assert.ok(!js.includes('localStorage.setItem("api-key"'), "API keys must never be written to local storage");
assert.equal(safeCsvCell("normal model"), '"normal model"', "ordinary CSV values should remain readable");
assert.equal(safeCsvCell('say "hello"'), '"say ""hello"""', "CSV quotes must be escaped");
for (const dangerous of ["=1+1", "+SUM(A1:A2)", "-1+2", "@cmd", "  =1+1", "\t=1+1", "\r=1+1"]) {
  const cell = safeCsvCell(dangerous);
  assert.ok(cell.startsWith("\"'"), "spreadsheet formula-like CSV cells must be prefixed with an apostrophe");
}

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
assert.ok(js.includes("safeDiagnostic(output.textContent)"), "copied report must be redacted");
assert.ok(js.includes("output.textContent = safeDiagnostic(message)"), "visible diagnostic output must be redacted before display");
assert.ok(js.includes('"Provider preset: " + safeDiagnostic(provider)'), "provider label in share report must be redacted");
assert.ok(js.includes('"Model: " + safeDiagnostic(model)'), "model label in share report must be redacted");
assert.ok(js.includes('copyReportButton.disabled = kind === "working"'), "copy must be disabled while a test is running");
assert.ok(js.includes('const customModel = $("model-id").value.trim()'), "custom model ID must override automatic model selection");
assert.ok(js.includes('const prompt = $("test-prompt").value.trim()'), "custom test prompt must be supported");
assert.ok(js.includes("performance.now()"), "response timing must use a monotonic clock");
assert.ok(js.includes("not first-token latency"), "timing report must explain that it is not TTFT");

assert.ok(js.includes('contentType.toLowerCase().includes("text/event-stream")'), "SSE content type matching must be case-insensitive");
assert.ok(js.includes("eventLines") && js.includes('line.startsWith("data:")'), "SSE parser must collect data fields by event");
assert.ok(js.includes('.join("\\n")'), "SSE parser must combine multi-line data fields before JSON parsing");
assert.ok(js.includes('if (line === "") dispatchEvent()'), "SSE parser must dispatch complete events on blank lines");

assert.ok(js.includes('line.startsWith("event:")'), "SSE parser must recognize named event types");
assert.ok(js.includes('type === "error" || chunk?.error'), "SSE parser must surface provider error events and error payloads");
assert.ok(js.includes('streamReader.releaseLock()'), "SSE reader lock must be released after completion or failure");
assert.ok(js.includes('await streamReader.cancel()'), "incomplete SSE readers must be cancelled before releasing the lock");
assert.ok(js.includes('if (data === "[DONE]") { sawDoneMarker = true; return; }'), "SSE parser must record the explicit completion marker");
assert.ok(js.includes("if (choice?.finish_reason) finishReason = choice.finish_reason"), "SSE parser must record provider finish_reason");
assert.ok(js.includes("!sawDoneMarker && !finishReason"), "unterminated SSE streams must not be treated as successful");
assert.ok(js.includes('incompleteError.failureType = "incomplete_stream"'), "incomplete SSE streams must have a distinct failure type");


const streamStart = js.indexOf("async function streamChat(");
const streamEnd = js.indexOf("\n\nfunction benchmarkFailure", streamStart);
assert.ok(streamStart >= 0 && streamEnd > streamStart, "streamChat implementation could not be isolated for behavioral tests");
const streamSource = js.slice(streamStart, streamEnd) + "\nthis.testStreamChat = streamChat;";
let mockFetch;
const streamContext = {
  settings: () => ({ base: "https://api.example.test/v1", key: "" }),
  fetch: (...args) => mockFetch(...args),
  AbortController, TextDecoder, TextEncoder, ReadableStream, URL, performance,
  setTimeout, clearTimeout
};
vm.runInNewContext(streamSource, streamContext);
const encodeStream = chunks => new ReadableStream({
  start(controller) {
    for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
    controller.close();
  }
});
const sseResponse = chunks => ({
  ok: true,
  headers: { get: name => name.toLowerCase() === "content-type" ? "text/event-stream; charset=utf-8" : null },
  body: encodeStream(chunks)
});
const jsonResponse = body => ({
  ok: true,
  headers: { get: () => "application/json" },
  text: async () => JSON.stringify(body)
});
mockFetch = async () => sseResponse([
  'data: {"choices":[{"delta":{"content":"hel',
  'lo"},"finish_reason":null}]}\r\n\r\n',
  'data: {"choices":[{"delta":{"content":" world"},"finish_reason":"stop"}]}\r\n\r\n'
]);
const completedStream = await streamContext.testStreamChat("test-model", "hello");
assert.equal(completedStream.answer, "hello world", "SSE chunks split across network reads should be reassembled");
assert.equal(completedStream.complete, true, "finish_reason should mark a stream complete");
assert.equal(completedStream.finishReason, "stop", "finish_reason should be retained");

mockFetch = async () => sseResponse([
  'data: {"choices":[\r\n',
  'data:   {"delta":{"content":"CRLF + multiline"},"finish_reason":"stop"}\r\n',
  'data: ]}\r\n\r\n'
]);
const multilineStream = await streamContext.testStreamChat("test-model", "hello");
assert.equal(multilineStream.answer, "CRLF + multiline", "SSE multiline data fields and CRLF boundaries should be parsed correctly");
mockFetch = async () => sseResponse([
  ': keep-alive\r',
  'event: message\rdata: {"choices":[{"delta":{"content":"CR-only"},"finish_reason":"stop"}]}\r\r'
]);
const crOnlyStream = await streamContext.testStreamChat("test-model", "hello");
assert.equal(crOnlyStream.answer, "CR-only", "SSE streams using standalone CR line endings should be parsed");

mockFetch = async () => sseResponse([
  ': heartbeat\r',
  '\ndata: {"choices":[{"delta":{"content":"split-CRLF"},"finish_reason":"stop"}]}\r',
  '\n\r\n'
]);
const splitCrLfStream = await streamContext.testStreamChat("test-model", "hello");
assert.equal(splitCrLfStream.answer, "split-CRLF", "CRLF delimiters split across network chunks should be parsed without losing events");



mockFetch = async () => sseResponse([
  'data: {"choices":[{"delta":{},"finish_reason":null}]}\r\n\r\n',
  'data: {"choices":[],"usage":{"prompt_tokens":3,"completion_tokens":2}}\r\n\r\n',
  'data: {"choices":[{"delta":{"content":"multi"},"finish_reason":null}]}\r\n\r\n',
  'data: {"choices":[{"delta":{"content":" line"},"finish_reason":"stop"}]}\r\n\r\n'
]);
const usageThenContent = await streamContext.testStreamChat("test-model", "hello");
assert.equal(usageThenContent.answer, "multi line", "usage-only and empty-delta chunks must not terminate or corrupt the answer");
assert.equal(usageThenContent.finishReason, "stop", "finish_reason from the final content choice should be retained");

mockFetch = async () => sseResponse([
  'data: {"error":{"message":"HTTP-200 provider error payload"}}\n\n'
]);
await assert.rejects(
  streamContext.testStreamChat("test-model", "hello"),
  /Streaming provider error: HTTP-200 provider error payload/,
  "JSON error payloads must reject even when delivered in a normal message event"
);

let releasedAfterReadFailure = false;
mockFetch = async () => ({
  ok: true,
  headers: { get: () => "text/event-stream" },
  body: {
    getReader: () => ({
      read: async () => { throw Error("simulated stream read failure"); },
      releaseLock: () => { releasedAfterReadFailure = true; }
    })
  }
});
await assert.rejects(
  streamContext.testStreamChat("test-model", "hello"),
  /simulated stream read failure/,
  "stream read failures should propagate"
);

assert.equal(releasedAfterReadFailure, true, "reader lock must be released after a read failure");

let cancelledAfterProviderError = false;
let releasedAfterProviderError = false;
mockFetch = async () => ({
  ok: true,
  headers: { get: () => "text/event-stream" },
  body: {
    getReader: () => ({
      read: async () => ({ value: new TextEncoder().encode('data: {"error":{"message":"stop now"}}\n\n'), done: false }),
      cancel: async () => { cancelledAfterProviderError = true; },
      releaseLock: () => { releasedAfterProviderError = true; }
    })
  }
});
await assert.rejects(
  streamContext.testStreamChat("test-model", "hello"),
  /Streaming provider error: stop now/,
  "provider error events should abort the stream"
);
assert.equal(cancelledAfterProviderError, true, "reader should be cancelled after a provider error");
assert.equal(releasedAfterProviderError, true, "reader lock should be released after a provider error");

mockFetch = async () => jsonResponse({
  choices: [{ message: { content: "non-streaming fallback" } }]
});
const fallbackResponse = await streamContext.testStreamChat("test-model", "hello");
assert.equal(fallbackResponse.answer, "non-streaming fallback", "JSON fallback responses should remain supported");
assert.equal(fallbackResponse.streaming, false, "JSON fallback must not be reported as streaming");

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
assert.ok(js.includes('.map(row => row.map(safeCsvCell).join(","))'), "CSV export must neutralize spreadsheet formula injection");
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
