import assert from "node:assert/strict"
import test from "node:test"
import { analyze, matchesSpan, MAX_SOURCE, presets, scoreBrief, verifyQuote } from "../src/brief.ts"
import { handoffText, safeExportText, safeHandoffItem } from "../src/export-text.ts"
import { DRAFT_KEY, enableDraft, resumeDraft, updateDraft, wipeDraft } from "../src/local-draft.ts"
import { settleWithin } from "../src/output-guard.ts"

test("preserves UTF-16 spans and actual line numbers across WhatsApp metadata and CRLF", () => {
  const text = "\u200e[12/10/26, 10:01 AM] Léa: 👋 We need a website.\r\n\r\n12/10/26, 10:02 - سارة: Launch is due 2026-10-15. 🚀\r\nPlease include checkout."
  const result = analyze(text)
  assert.deepEqual(result.rows.map(row => row.line), [1, 3, 4])
  assert.equal(result.rows[0].text, "👋 We need a website.")
  for (const row of result.rows) {
    assert.equal(text.slice(row.start, row.end), row.text)
    assert.equal(verifyQuote(text, row, row.text), "Exact")
  }
  assert.equal(verifyQuote(text, result.rows[0], "👋 WE NEED  A WEBSITE."), "Exact")
  assert.equal(verifyQuote(text, result.rows[0], "We need a mobile website."), "Fuzzy")
  assert.equal(verifyQuote(text, result.rows[0], "No longer applicable."), "Missing")
  assert.equal(verifyQuote(`X${text}`, result.rows[0], result.rows[0].text), "Missing")
  assert.equal(matchesSpan(text, { ...result.rows[0], start: -1 }), false)
  assert.equal(matchesSpan(text, { ...result.rows[0], end: Infinity }), false)
})

test("sample flags dates, budgets and replacements with individually valid spans", () => {
  const source = presets["E-commerce Redesign"]
  const result = analyze(source)
  assert.deepEqual([...result.disputed].sort(), ["budget", "platform", "timeline"])
  assert.ok(result.radar.some(group => group.hits.some(hit => hit.text === "more premium")))
  for (const span of result.alerts.flatMap(alert => alert.spans)) assert.equal(source.slice(span.start, span.end), span.text)
  assert.equal(analyze(presets["Injection Trap"]).ignored, 1)
})

test("equivalent deadlines, currencies, caps and ranges don't conflict", () => {
  const text = "Launch is due October 15.\nDeadline is 2026-10-15.\nDelivery is due 15 October 2026.\nBudget is between $10k and $12k.\nCost is USD 11,000.\nKeep spend under $15,000."
  assert.equal(analyze(text).disputed.size, 0)
  assert.equal(analyze("Delivery in 2 weeks. Delivery within 14 days.").disputed.size, 0)
  assert.equal(analyze("Deadline is 2026-02-30.").rows.length, 0)
  assert.equal(analyze("Budget is ₹90,000. Price is INR 110000.").disputed.has("budget"), true)
  assert.equal(analyze("Budget is $12,000. Keep spend under $12,000.").disputed.has("budget"), true)
})

test("waivers cannot resolve conflicts or recover more than ten points", () => {
  const source = presets["E-commerce Redesign"]
  const result = analyze(source)
  const rows = result.rows.map(row => ({ ...row, tier: verifyQuote(source, row, row.text) }))
  const base = scoreBrief(rows, result.disputed, {})
  const waived = scoreBrief(rows, result.disputed, { timeline: "Date flexible", platform: "Prototype only", budget: "Pending", acceptance: "Not disputed" })
  assert.equal(waived.reduce((total, item) => total + item.recovery, 0), 10)
  assert.equal(waived.filter(item => item.conflict && !item.present).length, 3)
  assert.equal(waived.reduce((total, item) => total + item.earned, 0) - base.reduce((total, item) => total + item.earned, 0), 10)
  assert.equal(scoreBrief([{ keys: ["scope"], tier: "Fuzzy" }], new Set(), {})[0].earned, 0)
  assert.equal(scoreBrief(rows, result.disputed, { budget: "\u202e\u200d" }).find(item => item.key === "budget").recovery, 0)
})

test("empty, oversized and malformed pastes fail safely; repeated analysis is stable", () => {
  for (const text of ["", " \r\n ", null, { text: "note" }, "😮".repeat(MAX_SOURCE)]) assert.equal(analyze(text).valid, false)
  const text = "\ud800 ASAP " + "a".repeat(MAX_SOURCE - 8)
  assert.deepEqual(analyze(text), analyze(text))
  assert.equal(analyze("Budget " + "9".repeat(MAX_SOURCE - 7)).rows.length, 0)
})

test("draft requires opt-in, round-trips editor state, and wipes only its key", () => {
  const entries = new Map([["another-key", "untouched"]])
  const storage = {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key),
  }
  assert.equal(resumeDraft(storage), null)
  entries.set(DRAFT_KEY, "{oops")
  assert.equal(resumeDraft(storage), null)
  entries.set(DRAFT_KEY, JSON.stringify({ version: 1, source: "Not opted in" }))
  assert.equal(resumeDraft(storage), null)
  const draft = { source: "Client note", active: null, edits: { "q:scope": "When?" }, added: [{ id: "new:0", text: "Design", done: false }], removed: ["auto:Test"], checked: { "new:0": true }, waivers: { budget: "Awaiting sign-off" } }
  const session = enableDraft(storage, draft)
  assert.deepEqual(resumeDraft(storage), { draft, session })
  assert.equal(updateDraft(storage, { ...draft, source: "New note" }, session), true)
  wipeDraft(storage)
  wipeDraft(storage)
  assert.equal(updateDraft(storage, draft, session), false, "a stale tab must not recreate a wiped draft")
  assert.equal(resumeDraft(storage), null)
  enableDraft(storage, { ...draft, source: "Another tab" })
  assert.equal(updateDraft(storage, draft, session), false, "a stale tab must not overwrite a new opt-in")
  assert.equal(resumeDraft(storage).draft.source, "Another tab")
  assert.equal(entries.get("another-key"), "untouched")
})

test("invalid stored fields are ignored without discarding previously opted-in drafts", () => {
  const legacy = '{"version":1,"optIn":true,"source":"Note","edits":{"q:scope":"Valid","__proto__":"Ignored"},"waivers":{"timeline":true,"other":"Ignored"},"removed":["auto:X","auto:X"]}'
  const restored = resumeDraft({ getItem: () => legacy })
  assert.equal(restored.session, null)
  assert.deepEqual(restored.draft.edits, { "q:scope": "Valid" })
  assert.deepEqual(restored.draft.waivers, {})
  assert.deepEqual(restored.draft.removed, ["auto:X"])
})

test("one plain-text bundle retains section order and neutralizes formula-like pasted lines", () => {
  const output = handoffText([
    { title: "Verified brief", items: ["Client wants a site."] },
    { title: "Deliverables checklist", items: ["[x] Scope"] },
    { title: "Client follow-up questions", items: ["Budget?\r\n=1+1"] },
  ])
  assert.equal(output, "BriefReady — Handoff Bundle\n\nVerified brief\n• Client wants a site.\n\nDeliverables checklist\n• [x] Scope\n\nClient follow-up questions\n• Budget? '=1+1\n")
})

test("handoff preserves literal markup as text, strips bidi overrides, and repairs lone surrogates", () => {
  const input = "<b>مرحبا 👋🏽</b>\r\n\u202e=1+1\u0000\ud800"
  assert.equal(safeExportText(input), "<b>مرحبا 👋🏽</b>\n'=1+1 �")
  assert.equal(safeHandoffItem(input), "<b>مرحبا 👋🏽</b> '=1+1 �")
})

test("a stalled clipboard operation raises a bounded fallback and late resolution cannot replace it", async () => {
  let finish
  const native = new Promise(resolve => { finish = resolve })
  const request = settleWithin(native, 5)
  await assert.rejects(request, /timed out/)
  finish("late")
  await assert.rejects(request, /timed out/)
  await assert.rejects(settleWithin(Promise.reject(new Error("denied")), 100), /denied/)
  assert.equal(await settleWithin(Promise.resolve("copied"), 100), "copied")
})
