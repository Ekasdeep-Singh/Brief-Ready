import { MAX_SOURCE, MAX_WAIVER, presets, weights } from "./brief.ts"

export const DRAFT_KEY = "briefready:round3:draft"
export type Preset = keyof typeof presets
export type CheckItem = { id: string; text: string; done: boolean }
export type Draft = {
  source: string
  active: Preset | null
  edits: Record<string, string>
  added: CheckItem[]
  removed: string[]
  checked: Record<string, boolean>
  waivers: Record<string, string>
}
type DraftStorage = Pick<Storage, "getItem" | "setItem">
type DraftSession = string | null // null is an existing opted-in draft from before session IDs.
const MAX_DRAFT = 2_000_000

const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value))
const string = (value: unknown): value is string => typeof value === "string"
const boolean = (value: unknown): value is boolean => typeof value === "boolean"
function record<T>(value: unknown, allowed: (key: string) => boolean, check: (item: unknown) => item is T): Record<string, T> {
  return isObject(value) ? Object.fromEntries(Object.entries(value).flatMap(([key, item]) => allowed(key) && check(item) ? [[key, item]] : [])) : {}
}

const itemKey = (key: string) => key.length <= MAX_SOURCE + 16 && /^(?:auto:.+|new:\d{1,4})$/s.test(key)
const editKey = (key: string) => itemKey(key) || key.length <= MAX_SOURCE + 16 && /^(?:req:|gap:|fuzzy:|q:)/.test(key)
function decode(raw: string | null) {
  if (!raw || raw.length > MAX_DRAFT) return null
  const data: unknown = JSON.parse(raw)
  if (!isObject(data) || data.version !== 1 || data.optIn !== true) return null
  if (data.session !== undefined && (!string(data.session) || !/^[\w-]{1,80}$/.test(data.session))) return null
  return { data, session: data.session ?? null }
}

export function ownsDraft(raw: string | null, session: DraftSession) {
  try { return decode(raw)?.session === session } catch { return false }
}

export function resumeDraft(storage: Pick<Storage, "getItem">): { draft: Draft; session: DraftSession } | null {
  try {
    const stored = decode(storage.getItem(DRAFT_KEY))
    if (!stored) return null
    const { data, session } = stored
    if (!string(data.source) || data.source.length > MAX_SOURCE) return null
    const active = string(data.active) && Object.hasOwn(presets, data.active) && presets[data.active as Preset] === data.source ? data.active as Preset : null
    const added: CheckItem[] = []
    const ids = new Set<string>()
    if (Array.isArray(data.added)) for (const item of data.added.slice(0, 200)) {
      if (!isObject(item) || !string(item.id) || !/^new:\d{1,4}$/.test(item.id) || ids.has(item.id) || !string(item.text) || item.text.length > 300) continue
      ids.add(item.id)
      added.push({ id: item.id, text: item.text, done: item.done === true })
    }
    return { session, draft: {
      source: data.source.replace(/\r\n?/g, "\n"), active, added,
      edits: record(data.edits, editKey, (value): value is string => string(value) && value.length <= MAX_SOURCE),
      checked: record(data.checked, itemKey, boolean),
      waivers: record(data.waivers, key => weights.some(item => item.key === key), (value): value is string => string(value) && value.length <= MAX_WAIVER),
      removed: Array.isArray(data.removed) ? [...new Set(data.removed.filter((item): item is string => string(item) && itemKey(item)))] : [],
    } }
  } catch { return null }
}

function storeDraft(storage: Pick<Storage, "setItem">, draft: Draft, session: DraftSession) {
  const value = JSON.stringify({ ...draft, version: 1, optIn: true, session: session ?? undefined })
  if (value.length > MAX_DRAFT) throw new Error("Draft exceeds local size limit")
  storage.setItem(DRAFT_KEY, value)
}

export function enableDraft(storage: Pick<Storage, "setItem">, draft: Draft) {
  // Local ownership marker, not a credential. Old tabs cannot normally overwrite a new opt-in.
  const session = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  storeDraft(storage, draft, session)
  return session
}

export function updateDraft(storage: DraftStorage, draft: Draft, session: DraftSession) {
  if (!ownsDraft(storage.getItem(DRAFT_KEY), session)) return false
  storeDraft(storage, draft, session)
  return true
}

export function wipeDraft(storage: Pick<Storage, "removeItem">) {
  storage.removeItem(DRAFT_KEY)
}
