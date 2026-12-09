// The project's retest default: the Bug state that puts a failed or blocked case in the retest queue of
// each plan of the project whose record names no exit criteria. Someone sets it from any plan's page,
// which adds an entry to the Discussion of that plan's work item, so Azure DevOps keeps who set it and
// when. Extension storage keeps, for the project, only a pointer to that entry, since no one plan's
// record can say which entry is the project's latest; the default stands only when the entry it points
// to backs it. A plan whose record names criteria keeps its own state. Pure: no SDK, no DOM, no clock.

import type { PlanSettings } from "./gonogo"
import { entryBlocks } from "./record"

const OPENING = "Test Plan Overview project retest default changed."
const RULE = /^Until a plan of this project has exit criteria on its record, a Bug in (.+) puts its failed or blocked cases in the retest queue\.$/s
// The longest state the page saves, as the criteria form allows.
const MAX_STATE = 128

// The parts of an entry on a work item's record that the default reads: the comment's id, who made it
// and when, as Azure DevOps keeps them, its text as first written, and whether it changed since.
export interface DefaultSource {
  id: number
  at: string
  by: string
  byId?: string
  html: string
  changed?: unknown
}

// The pointer extension storage keeps: the state, and the work item and comment of the entry that set it.
export interface StoredDefault {
  readyForRetest: string
  item: number
  entry: number
}

// A default that stands, with who set it and when, from its entry.
export interface RetestDefault extends StoredDefault {
  by: string
  at: string
}

// The state an entry sets as the project's retest default, or null when it is not such an entry or the
// page cannot read it.
export function readDefaultEntry(blocks: readonly string[]): string | null {
  const rule = RULE.exec(blocks[1] ?? "")
  return blocks[0] === OPENING && blocks.length === 2 && rule && rule[1].trim() ? rule[1] : null
}

// The document extension storage keeps for the project, keyed by the project's id.
export const storedDefaultDoc = (projectId: string, d: StoredDefault) =>
  ({ id: projectId, version: 1, readyForRetest: d.readyForRetest, item: d.item, entry: d.entry })

const isId = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n > 0

// The pointer in a stored document, or null; and when it cannot be read, why it is ignored.
export function readStoredDefault(raw: unknown): { stored: StoredDefault | null; problem: string | null } {
  if (raw === null || raw === undefined) return { stored: null, problem: null }
  const r = raw as Record<string, unknown>
  if (typeof raw === "object" && typeof r.version === "number" && r.version > 1) {
    return { stored: null, problem: "The project's retest default in extension storage is from a newer version of this page, so it is ignored." }
  }
  const { readyForRetest, item, entry } = r ?? {}
  if (typeof raw !== "object" || r.version !== 1 || typeof readyForRetest !== "string" || !readyForRetest.trim() || readyForRetest.length > MAX_STATE || !isId(item) || !isId(entry)) {
    return { stored: null, problem: "The project's retest default in extension storage cannot be read, so it is ignored." }
  }
  return { stored: { readyForRetest, item, entry }, problem: null }
}

const isDeleted = (changed: unknown) => !!changed && typeof changed === "object" && (changed as { deleted?: unknown }).deleted === true

// Whether the default the pointer names stands, given the entries of the work item it points to, or
// null when they could not be read, and whether that work item is in the project. It stands only on
// an entry that sets the same state, as first written and never changed since, by an account Azure
// DevOps names.
export function defaultOnRecord(stored: StoredDefault, entries: readonly DefaultSource[] | null, inProject: boolean): { standing: RetestDefault | null; problem: string | null } {
  const where = `The entry in the Discussion of work item ${stored.item} that set the project's retest default`
  if (!entries) {
    return { standing: null, problem: `The record of work item ${stored.item}, which holds the project's retest default, could not be read, so the default does not apply.` }
  }
  const e = entries.find(x => x.id === stored.entry)
  const blocks = e ? entryBlocks(e.html) : []
  if (!e || !inProject || blocks[0] !== OPENING) {
    return { standing: null, problem: "The project's retest default in extension storage is not on the record, so it is ignored." }
  }
  if (e.changed) return { standing: null, problem: `${where} was ${isDeleted(e.changed) ? "deleted" : "edited after it was made"}, so the default does not apply.` }
  const state = readDefaultEntry(blocks)
  if (state === null || !e.byId) return { standing: null, problem: `${where} cannot be read, so the default does not apply.` }
  if (state !== stored.readyForRetest) {
    return { standing: null, problem: "The project's retest default in extension storage is not on the record, so it is ignored." }
  }
  return { standing: { ...stored, by: e.by, at: e.at }, problem: null }
}

// The settings a plan works by: its record's, but with the project's retest default when one stands and
// the plan's record was read and names no criteria. A record whose latest criteria cannot be read keeps
// its own settings, since those criteria may name another state.
export function withRetestDefault(settings: PlanSettings, noCriteria: boolean, standing: RetestDefault | null): PlanSettings {
  return noCriteria && standing ? { ...settings, readyForRetest: standing.readyForRetest } : settings
}

// What the page says when this plan's record holds a change to the default made after the one that
// stands, or any when none stands, which a save that failed partway leaves. The page asks this only
// when storage holds no pointer it cannot use, which it names instead.
export function unappliedNotice(planEntries: readonly DefaultSource[] | null, planId: number, standing: RetestDefault | null): string | null {
  const later = (e: DefaultSource) =>
    !standing ? true : standing.item === planId ? e.id > standing.entry : Date.parse(e.at) > Date.parse(standing.at)
  const unapplied = (planEntries ?? []).some(e => !e.changed && !!e.byId && readDefaultEntry(entryBlocks(e.html)) !== null && later(e))
  return unapplied
    ? "The Discussion of this plan's work item records a change to the project's retest default that extension storage does not hold, so that change does not apply. Save the default again to apply it."
    : null
}
