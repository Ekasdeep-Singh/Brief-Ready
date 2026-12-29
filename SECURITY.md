# Static hosting

BriefReady is a static, browser-only workspace. Build with `pnpm build` and deploy `dist/`. The draft stays in memory by default. If explicitly enabled, local saving stores an unencrypted draft under the current site origin. Reset / Wipe removes that draft and clears the current workspace; it cannot remove clipboard, download, or print copies.

Enforce HTTPS at the host, redirect HTTP to HTTPS, and set these response headers for the production build (not Vite's development server):

```text
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

If embedding is required, replace `frame-ancestors 'none'` with the exact allowed origins. The application does not make network requests after loading; the page must already be loaded to work offline. This is not an installed offline cache.

The parser does not execute pasted instructions or use any external model. Its instruction-line filter is heuristic. Quote matching checks source ranges and wording overlap, not truth, intent, or authorship. Review unresolved alerts and the exported handoff before sharing.

Do not paste passwords, keys, or sensitive personal information. Handoff output is plain text or a print layout rendered as text nodes. It strips bidirectional control characters (ordinary RTL text is retained) and prefixes formula-like input lines with an apostrophe. When importing into a spreadsheet, treat content as text. A browser clipboard request already in progress cannot be recalled by Reset / Wipe.
