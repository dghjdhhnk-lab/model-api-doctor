import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const html = readFileSync("index.html", "utf8");
const js = readFileSync("app.js", "utf8");

const requiredIds = ["provider", "base-url", "api-key", "models-btn", "chat-btn", "status", "output"];
for (const id of requiredIds) {
  assert.match(html, new RegExp(`id=["']${id}["']`), `index.html is missing #${id}`);
}

assert.match(html, /id=["']api-key["'][^>]*type=["']password["']/i,
  "API key input must be a password field");
assert.match(js, /function safeUrl\s*\(/, "URL redaction helper is missing");
assert.match(js, /function safeDiagnostic\s*\(/, "diagnostic redaction helper is missing");
assert.match(js, /AbortController/, "requests should support cancellation and timeout");
assert.match(js, /25_?000|25000/, "request timeout should remain configured");
assert.doesNotMatch(js, /localStorage\s*\.|sessionStorage\s*\./,
  "API credentials must not be persisted in browser storage");

for (const provider of ["openai", "gemini", "deepseek", "openrouter", "groq", "mistral", "siliconflow"]) {
  assert.ok(html.includes('<option value="' + provider + '">'), "missing provider preset: " + provider);
  assert.ok(js.includes(provider + ': "https://'), "missing provider base URL: " + provider);
}

console.log("Smoke checks passed.");
