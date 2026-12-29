# BriefReady — Round 3

BriefReady is a zero-login, browser-only workspace for turning client messages into project handoffs. Start with **E-commerce Redesign**: select a date, price, or platform alert to jump to its source; edit a quote in **Quoted Source Evidence** to see its match tier change. Resolve conflicts by editing the source, or document why you’ll proceed despite them. Review the checklist and questions, then use **Handoff Bundle** to download or copy the text or print it to PDF.

## Verification and privacy

- `src/brief.ts` scans raw text with 1-based line numbers and 0-based, end-exclusive UTF-16 offsets. The editor uses browser-normalized line endings; the parser also accepts raw CRLF. Common chat timestamps and sender prefixes are skipped without shifting offsets. **Exact** means the source matches after Unicode NFC, case, and whitespace normalization. **Fuzzy** means at least two shared tokens and at least 65% token overlap by Dice similarity. **Missing** earns no evidence credit, as does **Fuzzy**. None of these tiers verify truth.
- Readiness awards the published criterion weights only for exact, undisputed evidence. Written waivers recover up to 5 points per disputed criterion (10 total, in score breakdown order). A waiver never cancels an alert, confirms a quote, or removes a follow-up question. Editing source text clears waivers.
- Date, budget, platform, and vague wording flags are heuristics, not semantic validation. Dates support English month names or ISO dates in deadline contexts and recognized durations; relative windows aren’t converted to calendar dates. Budget checks compare supported currency cues and ranges (no exchange rates or line-item arithmetic). Platform replacement checks use a limited tool vocabulary. Review distinct milestones, line items, and possible false positives yourself.
- Pasted text is untrusted. Lines flagged by the instruction-detection rules are quarantined and excluded from scoring and evidence. Try the **Injection Trap** preset to see this in action. Detection is heuristic; the app never executes pasted text.
- `src/App.tsx` derives the workspace and both export views from the same state. Source highlighting uses native text selection, and print renders React text nodes, not HTML from the draft. `src/export-text.ts` applies the same plain-text cleanup to handoff items in print, copy, and download.
- `src/local-draft.ts` stores one unencrypted draft in browser storage only after **Save draft on this browser** is enabled. Reload resumes a valid opted-in draft on the same browser and site. Turning saving off removes the saved copy but keeps the current workspace. **Reset / Wipe** also clears the current workspace and turns saving off. Other tabs stop saving when they detect removal or replacement; their in-memory work is not synchronized. Work in one tab when saving. No accounts, runtime API requests, cloud sync, or telemetry. See [SECURITY.md](SECURITY.md).

## Run locally

Use Node.js 22 (22.18+ for built-in TypeScript test loading) and pnpm 10.34.3 as configured in `.mise.toml`. The lockfile and Make install script use frozen installs; production output is in `dist/`. `.figma/make/site.json` configures the deployed page metadata.

```sh
pnpm install --frozen-lockfile
pnpm verify
pnpm dev
```

`pnpm verify` runs the offline regression tests, TypeScript check, and production build. For a browser smoke test: load the default sample; convert an exact quote to fuzzy, then restore it; enter waiver notes for all three conflicts and check the +10 cap; enable saving, refresh, then wipe and refresh again; double-click Download text and use Print / Save PDF to compare the contents. Test clipboard denial to confirm the inline manual-copy fallback.
