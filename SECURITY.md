# Security

## Threat model and mitigations

| Threat | Mitigation |
| --- | --- |
| Command execution | Input is only tokenized. No `eval`, `Function`, shell or server is involved. |
| XSS / unsafe HTML / malicious Markdown | All text renders through React, which escapes it. There is no `dangerouslySetInnerHTML` anywhere. Imported pages are stored as plain text. Markdown is parsed into a data tree and rendered as React elements; raw HTML stays literal text and only http(s), mailto and in-app links are kept. A strict CSP (`script-src 'self'`, `object-src 'none'`, `connect-src 'self'`) is set in `index.html`. |
| ReDoS | User regexes run only in a Web Worker that is terminated after 1 s. Pattern and text size are capped. The parsers use no user-supplied regexes. |
| Excessive recursion / huge input | Parsers cap input at 20,000 characters and nesting depth at 16, and emit diagnostics when either cap is hit. |
| SSRF / data exfiltration | The app makes requests only to its own origin (`connect-src 'self'`). URLs in commands are never fetched. |
| Path traversal | No filesystem access in the browser. Ingestion reads only from the given source directory and writes fixed output paths. |
| Malicious import files | Workspace JSON is size-capped (5 MB) and validated key by key. Unknown keys are dropped. |
| Secrets in pasted commands | `findSecrets` marks likely credentials and adds a privacy risk. The text is never sent anywhere. |

## Reporting

Please open a private security advisory on the repository rather than a public issue.
