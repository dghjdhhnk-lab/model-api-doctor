(function (root) {
  "use strict";
  function safeUrl(value) {
    try {
      const url = new URL(String(value));
      for (const name of [...url.searchParams.keys()]) {
        if (/(?:api[_-]?key|key|token|secret|password|auth|credential)/i.test(name)) {
          url.searchParams.set(name, "[REDACTED]");
        }
      }
      if (url.username || url.password) {
        url.username = "[REDACTED]";
        url.password = "[REDACTED]";
      }
      return url.toString();
    } catch {
      return String(value).replace(/([?&](?:[^=]*(?:api[_-]?key|key|token|secret|password|auth|credential)[^=]*)=)[^&]*/gi, "$1[REDACTED]");
    }
  }
  function safeDiagnostic(value, apiKey = "") {
    let text = String(value);
    if (apiKey) text = text.split(apiKey).join("[REDACTED API KEY]");
    text = text.replace(/(\b(?:authorization|proxy-authorization)\b["']?\s*[:=]\s*["']?\s*(?:bearer|basic)\s+)[^\s"',;)}\]]+/gi, "$1[REDACTED]");
    text = text.replace(/(\b(?:x-api-key|api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret|password|credential)\b["']?\s*[:=]\s*["']?)[^\s"',;)}\]]+/gi, "$1[REDACTED]");
    text = text.replace(/(\bkey\b\s*[:=]\s*["'])[^"']+(["'])/gi, "$1[REDACTED]$2");
    text = text.replace(/\bsk-[A-Za-z0-9_-]{12,}\b/g, "[REDACTED TOKEN]");
    text = text.replace(/\bAIza[A-Za-z0-9_-]{20,}\b/g, "[REDACTED TOKEN]");
    text = text.replace(/\bya29\.[A-Za-z0-9_-]{20,}\b/g, "[REDACTED TOKEN]");
    text = text.replace(/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, "[REDACTED TOKEN]");
    text = text.replace(/\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, "[REDACTED TOKEN]");
    return text.replace(/https?:\/\/[^\s"'<>]+/gi, url => safeUrl(url));
  }
  function safeCsvCell(value) {
    let text = String(value ?? "");
    if (/^[\\s\\u0000-\\u001f]*[=+\\-@]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }
  root.ModelApiRedaction = Object.freeze({ safeUrl, safeDiagnostic, safeCsvCell });
})(typeof globalThis !== "undefined" ? globalThis : this);
