# Contributing

Thanks for your interest in Model API Doctor!

## Before opening an issue

- Search existing issues to avoid duplicates.
- Never include API keys, authorization headers, account IDs, or private request/response data.
- Include the provider, endpoint format (redact host paths if private), browser, and exact error message.

## Changes

1. Keep the app static and local-first unless a design discussion explicitly agrees otherwise.
2. Never send API keys to a project-owned server. Requests should go directly from the browser to the API host entered by the user.
3. Do not store API keys in localStorage, sessionStorage, cookies, URLs, analytics, or logs.
4. Prefer small, focused changes with clear commit messages.
5. Update the README when user-facing behavior changes.

## Testing checklist

- Check that the model-list request handles success and common HTTP errors.
- Check that chat testing handles success, empty responses, timeouts, and provider errors.
- Confirm that secrets are not printed in diagnostics.
- Test on a mobile-sized viewport as well as desktop.

## Pull requests

Describe the problem, the change, how it was tested, and any provider-specific limitations.
