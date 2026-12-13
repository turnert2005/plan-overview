// The rounds of a plan: which round each run belongs to, by a run name that starts with its round, such
// as "Round 2:" or "UAT round 2", or else by the round dates the plan's owner recorded, each round's counts, and each case's
// outcome in each round and how it moved into the current one. Pure: no SDK and no DOM.

import { resultsByPoint, rollUpRuns, type Point, type Result } from "./model"
import { addDays } from "./trend"
import { startOfDayIn } from "./words"

// A round's first and last whole day, as the owner recorded them.
export interface RoundWindow {
  round: number
  first: string
  last: string
}

// Whether a day written as YYYY-MM-DD is one the calendar has.
export function realDay(ymd: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  if (!m) return false
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(Date.UTC(year, month - 1, day))
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day
}

// The round dates the plan's owner recorded, in the owner's time zone, which the entry names.
export interface RoundDates {
  timeZone: string
  windows: RoundWindow[]
}

export type RoundOutcome = "passed" | "failed" | "blocked"

export type Movement = "newlyFailing" | "stillFailing" | "newlyBlocked" | "stillBlocked" | "firstRun" | "notRerun" | "fixed" | "stillPassing"

// The order the cases are listed in, the ones that need attention first.
export const MOVEMENTS: readonly Movement[] = ["newlyFailing", "stillFailing", "newlyBlocked", "stillBlocked", "firstRun", "notRerun", "fixed", "stillPassing"]

// A round's first and last moment, its runs, and its cases run, passed, failed and blocked.
export interface RoundRow {
  round: number
  first: string
  last: string
  runs: number
  cases: number
  passed: number
  failed: number
  blocked: number
}

// A case's outcome in each round it ran in, and its movement into the current round.
export interface RoundCase {
  caseId: number
  title: string
  outcomes: Map<number, RoundOutcome>
  movement: Movement
}

export interface Rounds {
  // How the runs were put in rounds: by their names, by the owner's round dates, or not at all.
  by: "names" | "dates" | "none"
  // Whether the owner recorded round dates that run names set aside.
  datesAside: boolean
  // The owner's time zone, when the round dates put the runs in rounds.
  timeZone: string | null
  // The round of each run in one, by run id.
  of: Map<number, number>
  // The runs set aside as roll-ups, by run id.
  aside: Set<number>
  rows: RoundRow[]
  // The highest round with a result.
  current: number | null
  cases: RoundCase[]
  // How many runs were set aside as roll-ups.
  rollUps: number
  // How many runs, not roll-ups, fall in no round while others do.
  outside: number
  // How many of the plan's cases have no result in any round.
  neverRun: number
}

// "Round", a number and a colon, as live plans name their runs, or "UAT round" and a number, as Scott's
// brief first named them.
const NAMED = /^\s*(?:round\s*(\d+)\s*:|UAT round\s*(\d+)\b)/i

// The round a run's name carries at its start, in any case: the number between "Round" and a colon,
// or the number after "UAT round".
export function roundOfName(name: string): number | null {
  const match = NAMED.exec(name)
  if (!match) return null
  const round = Number(match[1] ?? match[2])
  return round >= 1 ? round : null
}

const WORST: readonly RoundOutcome[] = ["failed", "blocked", "passed"]

function worse(a: RoundOutcome | undefined, b: RoundOutcome): RoundOutcome {
  return a === undefined || WORST.indexOf(b) < WORST.indexOf(a) ? b : a
}

function isRoundOutcome(outcome: Result["outcome"]): outcome is RoundOutcome {
  return outcome === "passed" || outcome === "failed" || outcome === "blocked"
}

// Each recorded round's first and last moment, in milliseconds.
function spans(dates: RoundDates): { round: number; start: number; end: number }[] {
  return dates.windows.map(w => ({
    round: w.round,
    start: startOfDayIn(w.first, dates.timeZone),
    end: startOfDayIn(addDays(w.last, 1), dates.timeZone) - 1,
  }))
}

// The rounds of a plan from its results, its points and the owner's round dates, when recorded.
export function planRounds(results: readonly Result[], points: readonly Point[], dates: RoundDates | null): Rounds {
  const byRun = new Map<number, Result[]>()
  for (const r of results) {
    const own = byRun.get(r.runId)
    if (own) own.push(r)
    else byRun.set(r.runId, [r])
  }
  const named = new Map<number, number>()
  for (const [runId, own] of byRun) {
    const round = roundOfName(own[0].runName ?? "")
    if (round !== null) named.set(runId, round)
  }
  const hasDates = dates !== null && dates.windows.length > 0
  const by: Rounds["by"] = named.size > 0 ? "names" : hasDates ? "dates" : "none"
  const windows = by === "dates" ? spans(dates!) : []
  let provisional = named
  if (by === "dates") {
    provisional = new Map()
    for (const [runId, own] of byRun) {
      const earliest = Math.min(...own.map(r => new Date(r.completed).getTime()))
      const span = windows.find(w => w.start <= earliest && earliest <= w.end)
      if (span) provisional.set(runId, span.round)
    }
  }
  const aside = rollUpRuns(results, provisional)
  const of = new Map([...provisional].filter(([runId]) => !aside.has(runId)))
  const outside = by === "none" ? 0 : [...byRun.keys()].filter(runId => !aside.has(runId) && !of.has(runId)).length

  const numbers = by === "dates" ? windows.map(w => w.round) : [...new Set(of.values())]
  const sorted = [...new Set(numbers)].sort((a, b) => a - b)

  // Each case's outcome in each round: the worst of each of its points' latest passed, failed or
  // blocked result in that round.
  const inRound = results.filter(r => of.has(r.runId))
  const byPoint = resultsByPoint(points, inRound)
  const outcomes = new Map<number, Map<number, RoundOutcome>>()
  const titles = new Map<number, string>()
  for (const p of points) {
    if (!titles.has(p.caseId)) titles.set(p.caseId, p.caseTitle)
    const latest = new Map<number, Result>()
    for (const r of byPoint.get(p.id) ?? []) {
      if (!isRoundOutcome(r.outcome)) continue
      const round = of.get(r.runId)!
      const was = latest.get(round)
      if (!was || r.completed > was.completed) latest.set(round, r)
    }
    if (latest.size === 0) continue
    const own = outcomes.get(p.caseId) ?? new Map<number, RoundOutcome>()
    for (const [round, r] of latest) own.set(round, worse(own.get(round), r.outcome as RoundOutcome))
    outcomes.set(p.caseId, own)
  }

  const rows: RoundRow[] = sorted.map(round => {
    const runs = [...of].filter(([, n]) => n === round).map(([runId]) => runId)
    const times = runs.flatMap(runId => byRun.get(runId)!.map(r => r.completed)).sort()
    const span = windows.find(w => w.round === round)
    const row: RoundRow = {
      round,
      first: span ? new Date(span.start).toISOString() : times[0] ?? "",
      last: span ? new Date(span.end).toISOString() : times[times.length - 1] ?? "",
      runs: runs.length,
      cases: 0,
      passed: 0,
      failed: 0,
      blocked: 0,
    }
    for (const own of outcomes.values()) {
      const outcome = own.get(round)
      if (outcome === undefined) continue
      row.cases++
      row[outcome]++
    }
    return row
  })
  const ran = rows.filter(r => r.cases > 0)
  const current = ran.length > 0 ? ran[ran.length - 1].round : null

  const cases: RoundCase[] = []
  if (current !== null) {
    for (const [caseId, own] of outcomes) {
      const now = own.get(current)
      const before = [...own.keys()].filter(n => n < current).sort((a, b) => b - a)
      const was = before.length > 0 ? own.get(before[0]) : undefined
      cases.push({ caseId, title: titles.get(caseId) ?? "", outcomes: own, movement: movementOf(now, was) })
    }
  }
  const rank = (c: RoundCase) => {
    const shown = c.outcomes.get(current!) ?? c.outcomes.get(Math.max(...c.outcomes.keys()))!
    return WORST.indexOf(shown)
  }
  cases.sort((a, b) => MOVEMENTS.indexOf(a.movement) - MOVEMENTS.indexOf(b.movement) || rank(a) - rank(b) || a.caseId - b.caseId)
  const neverRun = [...titles.keys()].filter(caseId => !outcomes.has(caseId)).length

  return {
    by,
    datesAside: by === "names" && hasDates,
    timeZone: by === "dates" ? dates!.timeZone : null,
    of,
    aside,
    rows,
    current,
    cases,
    rollUps: aside.size,
    outside,
    neverRun,
  }
}

// A case's runs in a round, or in no round: how many passed of those that passed, failed or were
// blocked.
export interface RoundRuns {
  round: number | null
  passed: number
  of: number
}

// A case's runs in each round, in round order, then those in no round, from its results. Roll-up runs
// are left out, and so is a round in which the case has no run that passed, failed or was blocked.
export function runsByRound(results: readonly Result[], rounds: Pick<Rounds, "of" | "aside">): RoundRuns[] {
  const counts = new Map<number | null, RoundRuns>()
  for (const r of results) {
    if (rounds.aside.has(r.runId) || !isRoundOutcome(r.outcome)) continue
    const round = rounds.of.get(r.runId) ?? null
    const entry = counts.get(round) ?? { round, passed: 0, of: 0 }
    entry.of++
    if (r.outcome === "passed") entry.passed++
    counts.set(round, entry)
  }
  return [...counts.values()].sort((a, b) => (a.round ?? Infinity) - (b.round ?? Infinity))
}

// Whether two rounds have results, so a count that compares a round with an earlier one means
// something.
export function roundsCompared(rounds: Pick<Rounds, "rows">): boolean {
  return rounds.rows.filter(row => row.cases > 0).length >= 2
}

// How a case moved into the current round, from its outcome there and in the latest earlier round
// it ran in.
function movementOf(now: RoundOutcome | undefined, was: RoundOutcome | undefined): Movement {
  if (now === undefined) return "notRerun"
  if (was === undefined) return "firstRun"
  if (now === "failed") return was === "failed" ? "stillFailing" : "newlyFailing"
  if (now === "blocked") return was === "blocked" ? "stillBlocked" : "newlyBlocked"
  return was === "passed" ? "stillPassing" : "fixed"
}
