# Model API Doctor

A lightweight, local-first diagnostic and benchmarking tool for OpenAI-compatible AI model APIs.

**Try it:** https://dghjdhhnk-lab.github.io/model-api-doctor/

## Why Model API Doctor?

When an API request fails, a generic error is rarely enough to explain what went wrong. Model API Doctor helps developers inspect endpoint configuration, identify common provider errors, and compare streaming performance — without sending API keys to a project-owned server.

## Features

- **Provider presets:** OpenAI, Google Gemini (OpenAI-compatible), DeepSeek, OpenRouter, Groq, Mistral, and SiliconFlow, plus custom endpoints.
- **Endpoint and model checks:** verify the API endpoint and retrieve the provider's model list.
- **Chat request diagnostics:** test an automatically selected or manually specified model with a customizable prompt.
- **Streaming benchmarks:** measure time to first non-empty content delta (TTFT) and total stream duration for up to five models.
- **Stream completion checks:** treat `[DONE]` or a non-null `finish_reason` as completion; streams that end without either are reported as potentially incomplete instead of being counted as successful. Providers should follow the OpenAI-compatible SSE completion convention.
- **Failure explanations:** classify common network, CORS/TLS, timeout, authentication, permission, endpoint, model, rate-limit, quota, and provider errors.
- **Local benchmark history:** keep up to 200 model results in the browser, with per-model TTFT trends and provider/model comparisons.
- **Transparent health heuristic:** compare observed success rate and TTFT latency. Scores require at least three runs and a successful streaming sample; this is a project-defined heuristic, not an official provider rating.
- **Shareable diagnostics:** copy an AI/support-ready report with provider, endpoint, and model context; API keys are explicitly excluded. Export benchmark history as CSV.
- CSV exports neutralize formula-like cell values to reduce spreadsheet formula-injection risk.

## Privacy and security

- API requests go directly from your browser to the API host you enter.
- API keys stay in the current browser tab's memory. They are not sent to a project-owned backend or saved in local storage.
- Diagnostic reports redact the active API key, credential-like URL parameters, authorization headers, common API-key/token fields, and recognizable provider tokens.
- Benchmark history stores timing, model ID, provider preset, timestamp, and result category — never API keys, prompts, or model response text.
- Use HTTPS for public API hosts. Plain HTTP is accepted only for localhost testing.
- Never share API keys, authorization headers, or screenshots that expose credentials.

Browser CORS restrictions and provider-specific API behavior may prevent some endpoints or models from being tested directly. A model appearing in a provider's model list does not guarantee that it supports chat completions or streaming.

## Quick start

1. Open the [live app](https://dghjdhhnk-lab.github.io/model-api-doctor/).
2. Choose a provider preset or **Custom / OpenAI-compatible**.
3. Enter the API key in the page. Do not paste it into an issue, chat, or screenshot.
4. Optionally enter an exact model ID and customize the test prompt.
5. Run **Check models**, **Test chat request**, or **Benchmark models + TTFT**.
6. Review the diagnosis and benchmark history. Share only the redacted diagnostic report when asking for help.

The standard chat test reports HTTP response timing. The streaming benchmark reports TTFT and full stream duration separately; TTFT includes network and provider latency and is not a measurement of a model's internal inference time.

## Contributing and feedback

Contributions, bug reports, provider compatibility notes, and focused feature suggestions are welcome.

- [Report a bug](https://github.com/dghjdhhnk-lab/model-api-doctor/issues/new?template=bug_report.md)
- [Request a feature](https://github.com/dghjdhhnk-lab/model-api-doctor/issues/new?template=feature_request.md)
- Read the [contribution guide](CONTRIBUTING.md)

When reporting a provider issue, include the provider, endpoint format (redact private paths), browser, model ID, and exact error category/message where possible. **Never include API keys, authorization headers, account IDs, or private request/response data.**

## Development

This is a static site built with HTML, CSS, and browser JavaScript. There is no application backend, analytics, or server-side key storage. Benchmark history is stored only in the current browser's local storage and can be cleared from the history panel.

The project includes a lightweight smoke-check workflow. Before submitting a pull request, run the checks defined in `.github/workflows/quality.yml` and describe what you tested, including any provider-specific limitations.

## License

[MIT](LICENSE)
