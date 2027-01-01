# Model API Doctor

A lightweight, local-first diagnostic tool for OpenAI-compatible AI model APIs.

**Live app:** https://dghjdhhnk-lab.github.io/model-api-doctor/

## What it does

- Checks an OpenAI-compatible API endpoint and retrieves its model list.
- Sends a small chat-completion request to verify that a model can respond.
- Explains common HTTP errors such as 401, 403, 404, 429, and 503.
- Keeps the API key in the current browser tab's memory; it is not stored by this app on a server or in local storage.

## Privacy and safety

- Requests go directly from your browser to the API host you enter.
- Use HTTPS for public API hosts. Plain HTTP is accepted only for localhost testing because HTTP can expose credentials in transit.
- Never share your API key or diagnostic screenshots that reveal it.
- Browser CORS restrictions may prevent some providers from being tested directly.

## Use

1. Open the live app.
2. Optionally choose the **OpenAI** or **Google Gemini (OpenAI-compatible)** preset. Presets fill in the base URL only.
3. For another provider, choose **Custom / OpenAI-compatible** and enter its documented API base URL.
4. Paste your API key.
5. Choose **Check models** or **Test chat request**.

The chat test tries up to three likely chat models from the model list. Provider-specific model capabilities can vary, so a listed model may still reject chat requests.

## Development

This is a static site: HTML, CSS, and browser JavaScript. There is no application backend, analytics, or server-side key storage.

## License

MIT
