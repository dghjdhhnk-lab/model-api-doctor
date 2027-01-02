# Model API Doctor

A lightweight, local-first diagnostic tool for OpenAI-compatible AI model APIs.

**Live app:** https://dghjdhhnk-lab.github.io/model-api-doctor/

## What it does

- Includes quick endpoint presets for OpenAI, Gemini, DeepSeek, OpenRouter, Groq, Mistral, and SiliconFlow.
- Checks an OpenAI-compatible API endpoint and retrieves its model list.
- Sends a chat-completion request with either an automatically selected model or a model ID you enter.
- Lets you customize the test prompt and reports model-list, chat-response, and total test timing for the standard non-streaming test.
- Benchmarks up to five chat models sequentially with OpenAI-compatible streaming requests, reporting TTFT (time to first non-empty content delta) and full stream duration.
- Checks whether tested models return streaming chat output; models that accept chat but do not return an event stream are reported separately.
- Shows a fastest-first TTFT leaderboard for successful streaming models in the current run.\n- Saves compact benchmark history locally in the browser (up to 200 model results), with per-model TTFT trend charts, a recent-results table, and a provider/model stability comparison. Stability is the observed success rate; groups need at least three runs for a meaningful score, and median TTFT is calculated from successful streaming runs.\n- Exports benchmark history as CSV and lets users clear local history. Only timing, model ID, provider preset, timestamp, and result category are saved; API keys, prompts, and model response text are never stored.
- Adds structured per-model failure categories (including explicit 25-second timeout diagnosis) and provider error details (with credential redaction); empty provider messages are identified as missing rather than shown as blank. Automatically retries HTTP 503 once per model; HTTP 404 and 429 are not retried.
- Produces an actionable diagnostic report for network/CORS/TLS failures, timeouts, authentication, permissions, endpoint/model mismatches, rate limits, and provider-side errors.
- Redacts API keys and credential-like URL parameters from diagnostic output.
- Copies the current diagnostic report to the clipboard with one click.
- Keeps the API key in the current browser tab's memory; it is not stored by this app on a server or in local storage.

## Privacy and safety

- Requests go directly from your browser to the API host you enter.
- Use HTTPS for public API hosts. Plain HTTP is accepted only for localhost testing because HTTP can expose credentials in transit.
- Never share your API key or diagnostic screenshots that reveal it.
- Browser CORS restrictions may prevent some providers from being tested directly.

## Use

1. Open the live app.
2. Optionally choose a provider preset: **OpenAI**, **Google Gemini (OpenAI-compatible)**, **DeepSeek**, **OpenRouter**, **Groq**, **Mistral**, or **SiliconFlow**. Presets fill in the base URL only; you must supply your own API key.
3. For another provider, choose **Custom / OpenAI-compatible** and enter its documented API base URL.
4. Paste your API key.
5. Optionally enter an exact model ID and customize the test prompt; leave the model ID blank to use automatic selection.
6. Choose **Check models**, **Test chat request**, or **Benchmark models + TTFT**. The benchmark tests up to five candidate models sequentially; enter a model ID to benchmark only that model. The standard chat test reports full HTTP response timing, while the streaming benchmark reports TTFT and full stream duration separately.
7. When the result appears, choose **Copy diagnostic report** to copy a redacted report you can share for troubleshooting. Scroll to **Benchmark history** to inspect per-model trends and provider/model stability comparisons and a transparent heuristic health score (70% success rate, 30% TTFT latency score scaled to 3 seconds). Health scores appear only after at least three runs and a successful streaming TTFT sample. This is a local comparison heuristic, not an official provider rating. The Health score trend chart shows the cumulative score after each run for the selected model, using the same formula and minimum sample rule. Each plotted point is labeled with its score and local test time. You can also export CSV or clear locally saved results.

The chat test tries up to three likely chat models from the model list. Provider-specific model capabilities can vary, so a listed model may still reject chat requests.

## Development

This is a static site: HTML, CSS, and browser JavaScript. There is no application backend, analytics, or server-side key storage. Benchmark history is stored only in this browser's local storage and can be cleared from the history panel.

## License

MIT
