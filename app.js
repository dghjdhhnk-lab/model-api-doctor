const $ = id => document.getElementById(id);
const statusEl = $("status");
const output = $("output");
const modelsButton = $("models-btn");
const chatButton = $("chat-btn");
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
  output.textContent = message;
}

const paint = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

function safeUrl(value) {
  try {
    const url = new URL(value);
    for (const name of [...url.searchParams.keys()]) {
      if (/(key|token|secret|password|auth|credential)/i.test(name)) {
        url.searchParams.set(name, "[REDACTED]");
      }
    }
    return url.toString();
  } catch {
    return String(value).replace(/([?&](?:[^=]*(?:key|token|secret|password|auth|credential)[^=]*)=)[^&]*/gi, "$1[REDACTED]");
  }
}

function safeDiagnostic(value) {
  const key = $("api-key").value.trim();
  let text = String(value);
  if (key) text = text.split(key).join("[REDACTED API KEY]");
  return text.replace(/https?:\/\/[^\s"'<>]+/gi, url => safeUrl(url));
}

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
  let guidance = "";
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    guidance = "\n\nPossible causes: browser CORS policy, DNS/TLS/network failure, or unavailable host. This does not by itself prove the API key is invalid.";
  } else if (/401|unauthorized/i.test(message)) {
    guidance = "\n\nThe server rejected authentication. Check the key and required authentication format.";
  } else if (/403|forbidden/i.test(message)) {
    guidance = "\n\nThe key may lack permission for this endpoint, model, project, or account.";
  } else if (/404|not found/i.test(message)) {
    guidance = "\n\nThe endpoint or model may not exist. Check the exact URL and model ID.";
  } else if (/429|rate.?limit/i.test(message)) {
    guidance = "\n\nThe provider may have rate-limited the request or the account may have insufficient quota.";
  } else if (/503|unavailable|overload/i.test(message)) {
    guidance = "\n\nThe provider may be temporarily overloaded. Wait briefly and try again.";
  }
  if (e?.requestUrl) {
    return message + guidance + "\n\nRequest URL: " + safeUrl(e.requestUrl) +
      "\n\nProvider response: " + safeDiagnostic(JSON.stringify(e.responseBody ?? {}, null, 2)).slice(0, 1800);
  }
  return message + guidance;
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
  modelsButton.disabled = chatButton.disabled = true;
  try { await task(); }
  catch (e) { result("bad", explain(e)); }
  finally { modelsButton.disabled = chatButton.disabled = false; }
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
  return ranked.filter((id, i, all) => all.indexOf(id) === i).slice(0, 3);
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
  const listing = await request("/models");
  const models = Array.isArray(listing.data) ? listing.data : [];
  const candidates = chatCandidates(models);
  if (!candidates.length) throw Error("The /models endpoint returned no suitable Gemini chat model. Check the provider's model list.");

  let data;
  let model;
  for (let i = 0; i < candidates.length; i++) {
    model = candidates[i];
    result("working", "Step 2/2: testing " + model + " (attempt " + (i + 1) + "/" + candidates.length + ")… maximum 25 seconds");
    await paint();
    try {
      data = await request("/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: "Reply with exactly the word OK. Do not add anything else." }],
        })
      });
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
    "\n\nHTTP request completed successfully.");
}));
