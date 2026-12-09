// The project's retest default: the Bug state that puts a failed or blocked case in the retest queue of
// each plan of the project whose record names no exit criteria. Someone sets it from any plan's page,
// which adds an entry to the Discussion of that plan's work item, so Azure DevOps keeps who set it and
// when. The newest such entry on any plan of the project decides, so the record alone sets the default
// and the extension's data storage plays no part in it. A plan whose record names criteria keeps its own
// state. Pure: no SDK, no DOM, no clock.

import type { PlanSettings } from "./gonogo"
import { changeWords, entryBlocks, type RecordEntry } from "./record"

const OPENING = "Test Plan Overview project retest default changed."
const RULE = /^Until a plan of this project has exit criteria on its record, a Bug in (.+) puts its failed or blocked cases in the retest queue\.$/s
// The longest state the page reads, as the criteria form allows.
const MAX_STATE = 128
// The words of the opening that a search of the Discussions of the project's plans looks for.
export const DEFAULT_WORDS = "project retest default"
// The most work items besides the plan's own that the page reads to find the newest entry.
export const MOST_ITEMS = 20

// The parts of an entry on a work item's record that the default reads: the comment's id, who made it
// and when, as Azure DevOps keeps them, its text as first written, and whether it changed since.
export type DefaultSource = Pick<RecordEntry, "id" | "at" | "by" | "byId" | "html" | "changed">

// A default that stands: the state, the work item and comment of the entry that set it, and who made
// that entry and when.
export interface RetestDefault {
  readyForRetest: string
  item: number
  entry: number
  by: string
  at: string
}

// What the page knows of the default. Known is false when it could not find every entry that may be the
// newest. Latest names the newest entry found, whether or not it can be read, so a save can tell when
// someone else changed the default meanwhile.
export interface DefaultRead {
  standing: RetestDefault | null
  known: boolean
  latest: { item: number; entry: number } | null
  problems: string[]
}

// A plan the search found whose Discussion may hold an entry, and when its work item last changed.
export interface DefaultCandidate {
  item: number
  changedAt: string
}

// The state an entry sets as the project's retest default, or null when it is not such an entry or the
// page cannot read it.
export function readDefaultEntry(blocks: readonly string[]): string | null {
  const rule = RULE.exec(blocks[1] ?? "")
  return blocks[0] === OPENING && blocks.length === 2 && rule && rule[1].trim() && rule[1].length <= MAX_STATE ? rule[1] : null
}

interface Found {
  item: number
  e: DefaultSource
}

// Whether one entry was made after another. Comments of one work item are numbered in the order they
// were made; across work items the time Azure DevOps keeps for each decides.
function isNewer(a: Found, b: Found): boolean {
  if (a.item === b.item) return a.e.id > b.e.id
  const d = Date.parse(a.e.at) - Date.parse(b.e.at)
  return d > 0 || (d === 0 && a.item > b.item)
}

// The newest entry on one work item that opens as a change to the default, whether or not it can be read.
function newestOn(item: number, entries: readonly DefaultSource[]): Found | null {
  let newest: Found | null = null
  for (const e of entries) {
    const found = { item, e }
    if (entryBlocks(e.html)[0] === OPENING && (!newest || isNewer(found, newest))) newest = found
  }
  return newest
}

const unknown = (problem: string): DefaultRead => ({ standing: null, known: false, latest: null, problems: [problem] })

// The default the newest entry sets. When that entry cannot be read, or Azure DevOps names no account
// for it, no earlier entry stands in for it, as with the exit criteria. An entry edited or deleted since
// counts as first written, and the page says so.
export function defaultOf(newest: { item: number; e: DefaultSource } | null): DefaultRead {
  if (!newest) return { standing: null, known: true, latest: null, problems: [] }
  const { item, e } = newest
  const latest = { item, entry: e.id }
  const state = readDefaultEntry(entryBlocks(e.html))
  if (state === null || !e.byId) {
    return {
      standing: null, known: true, latest,
      problems: [`The latest change to the project's retest default, which ${e.by || "someone"} made in the Discussion of work item ${item}, cannot be read, so no default applies until someone saves the default again.`],
    }
  }
  return {
    standing: { readyForRetest: state, item, entry: e.id, by: e.by, at: e.at }, known: true, latest,
    problems: e.changed ? [`The change to the project's retest default that ${e.by || "someone"} made in the Discussion of work item ${item} ${changeWords(e.changed)}`] : [],
  }
}

// The project's retest default, from the entries of the plan's own work item and of the plans a search
// found, read most recently changed first. A work item that last changed before the newest entry found
// cannot hold a newer one, so the reading stops there. When a work item that may hold a newer entry
// cannot be read, or more of them may than the page reads, no default applies, since that entry may be
// the one that changed it.
export async function projectDefault(
  plan: { item: number; entries: readonly DefaultSource[] },
  found: readonly DefaultCandidate[],
  readItem: (item: number) => Promise<readonly DefaultSource[]>,
  most = MOST_ITEMS,
): Promise<DefaultRead> {
  // A time that cannot be read sorts first and never stops the reading.
  const order = found
    .filter(c => c.item !== plan.item)
    .map(c => ({ item: c.item, time: Number.isNaN(Date.parse(c.changedAt)) ? Number.MAX_VALUE : Date.parse(c.changedAt) }))
    .sort((a, b) => b.time - a.time)
  let newest = newestOn(plan.item, plan.entries)
  let read = 0
  for (const c of order) {
    if (newest && c.time < Date.parse(newest.e.at)) break
    if (read === most) {
      return unknown(`More than ${most} other plans of the project may hold a later change to its retest default, so the page cannot tell which change is the latest, and no default applies.`)
    }
    read++
    let entries: readonly DefaultSource[]
    try {
      entries = await readItem(c.item)
    } catch {
      return unknown(`The Discussion of work item ${c.item}, which may hold a later change to the project's retest default, could not be read, so no default applies.`)
    }
    const theirs = newestOn(c.item, entries)
    if (theirs && (!newest || isNewer(theirs, newest))) newest = theirs
  }
  return defaultOf(newest)
}

// Whether two reads found the same newest entry.
export const sameLatest = (a: DefaultRead["latest"], b: DefaultRead["latest"]) =>
  a === b || (!!a && !!b && a.item === b.item && a.entry === b.entry)

// The settings a plan works by: its record's, but with the project's retest default when one stands and
// the plan's record was read and names no criteria. A record whose latest criteria cannot be read keeps
// its own settings, since those criteria may name another state.
export function withRetestDefault(settings: PlanSettings, noCriteria: boolean, standing: RetestDefault | null): PlanSettings {
  return noCriteria && standing ? { ...settings, readyForRetest: standing.readyForRetest } : settings
}
