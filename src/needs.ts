// What the plan still needs: the Bugs ranked by the cases they hold, the retest queue and the blocked
// cases, each with who owns the next step. Pure: no SDK, no DOM, no clock.

import { holdsGoLive, isClosed, type Holding } from "./gonogo"
import { latestResult, pushTo, resultsByPoint, type Bug, type OtherItem, type Outcome, type Person, type Point, type Result } from "./model"

export interface BugRow {
  bug: Bug
  // Whether it holds the go-live at the plan's level.
  holds: boolean
  // The cases of the plan it fails, each with the configurations of the points whose results found it,
  // none when it is only linked to the case.
  cases: { caseId: number; title: string; configurations: string[] }[]
  // How many cases it holds failed or blocked, or 0 when the Bug is Closed.
  held: number
  // How many cases it failed in a round before the current one whose every such point passes now, or 0
  // without such a round.
  earlierPassing: number
}

// What a Bug's cases are counted by: each failed or blocked point's latest result, and the rounds.
export interface HeldBy {
  // The results without roll-up runs.
  ran: readonly Result[]
  // The cases that link each work item by Tests or Tested By.
  testLinks: ReadonlyMap<number, readonly number[]>
  // The work items the results name outside the Bug category.
  others?: ReadonlySet<number>
  // The round of each run, by run id, and the current round, when two rounds have results.
  rounds?: { of: ReadonlyMap<number, number>; current: number }
}

export interface RetestRow {
  caseId: number
  title: string
  configuration: string
  outcome: Outcome
  // The outcome's own name when it is counted as failed but is not Failed, such as Inconclusive.
  outcomeName?: string
  // The point's Bugs in the ready-for-retest state.
  bugs: Bug[]
  owner: Person | null
}

export type WaitsOn =
  | { kind: "bug"; bug: Bug; owner: Person | null }
  | { kind: "note"; text: string; owner: Person | null }
  | { kind: "unknown"; owner: Person | null }

export interface BlockedRow {
  pointId: number
  caseId: number
  title: string
  configuration: string
  waitsOn: WaitsOn[]
}

const isHeld = (p: Point) => p.outcome === "failed" || p.outcome === "blocked"

function titles(points: readonly Point[]): Map<number, string> {
  const map = new Map<number, string>()
  for (const p of points) if (!map.has(p.caseId)) map.set(p.caseId, p.caseTitle)
  return map
}

// The Bugs by the number of cases they hold failed or blocked, then open before Closed, then by
// severity with no severity last, then by id. Give it the results that found the Bugs, so each case
// names its configurations. Given what to count by, a Bug holds the cases whose failed or blocked
// point's latest result links it, or, when that result links no Bug or there is none, the cases that
// link it by Tests or Tested By; without it, a Bug holds every failed or blocked case linked to it.
export function rankBugs(bugs: readonly Bug[], points: readonly Point[], holding: Holding, results: readonly Result[] = [], by?: HeldBy): BugRow[] {
  const title = titles(points)
  const pinned = bugPoints(points, results)
  const held = by ? heldByLatest(points, by) : heldByLinks(bugs, points)
  const earlier = by?.rounds ? earlierPassing(points, by.ran, by.rounds) : new Map<number, number>()
  const rows = bugs.map(bug => ({
    bug,
    holds: holdsGoLive(bug, holding),
    cases: casesOf(bug.id, bug.caseIds, title, pinned),
    held: isClosed(bug) ? 0 : held.get(bug.id)?.size ?? 0,
    earlierPassing: earlier.get(bug.id) ?? 0,
  }))
  const severity = (b: Bug) => b.severity ?? Number.MAX_SAFE_INTEGER
  return rows.sort((a, b) =>
    b.held - a.held || Number(isClosed(a.bug)) - Number(isClosed(b.bug)) || severity(a.bug) - severity(b.bug) || a.bug.id - b.bug.id)
}

// The failed or blocked cases linked to each Bug, by the Bug's id.
function heldByLinks(bugs: readonly Bug[], points: readonly Point[]): Map<number, Set<number>> {
  const heldCases = new Set(points.filter(isHeld).map(p => p.caseId))
  return new Map(bugs.map(bug => [bug.id, new Set(bug.caseIds.filter(id => heldCases.has(id)))]))
}

// The cases each work item holds, by its id: the Bugs a failed or blocked point's latest result links,
// or, when it links none, the work items its case links by Tests or Tested By.
function heldByLatest(points: readonly Point[], by: HeldBy): Map<number, Set<number>> {
  const held = new Map<number, Set<number>>()
  const linking = new Map<number, number[]>()
  for (const [id, caseIds] of by.testLinks) for (const caseId of caseIds) pushTo(linking, caseId, id)
  const heldPoints = points.filter(isHeld)
  const byPoint = resultsByPoint(heldPoints, by.ran)
  for (const p of heldPoints) {
    const latest = latestResult(byPoint.get(p.id) ?? [])
    const linked = (latest?.bugIds ?? []).filter(id => !by.others?.has(id))
    for (const id of linked.length ? linked : linking.get(p.caseId) ?? []) {
      let cases = held.get(id)
      if (!cases) held.set(id, (cases = new Set()))
      cases.add(p.caseId)
    }
  }
  return held
}

// How many cases each Bug failed in a round before the current one whose every point that failed so,
// with a result that links the Bug, passes now, by the Bug's id.
function earlierPassing(points: readonly Point[], ran: readonly Result[], rounds: NonNullable<HeldBy["rounds"]>): Map<number, number> {
  const byPoint = resultsByPoint(points, ran)
  // Each Bug's cases, each with whether every such point passes now.
  const cases = new Map<number, Map<number, boolean>>()
  const seen = new Set<number>()
  for (const p of points) {
    if (seen.has(p.id)) continue
    seen.add(p.id)
    const failedEarlier = (byPoint.get(p.id) ?? []).filter(r => {
      const round = rounds.of.get(r.runId)
      return r.outcome === "failed" && round !== undefined && round < rounds.current
    })
    for (const id of new Set(failedEarlier.flatMap(r => r.bugIds))) {
      let ofBug = cases.get(id)
      if (!ofBug) cases.set(id, (ofBug = new Map()))
      ofBug.set(p.caseId, (ofBug.get(p.caseId) ?? true) && p.outcome === "passed")
    }
  }
  return new Map([...cases].map(([id, ofBug]) => [id, [...ofBug.values()].filter(Boolean).length]))
}

// Each case with its title and the configurations of the points whose results name the work item.
function casesOf(id: number, caseIds: readonly number[], title: ReadonlyMap<number, string>, pinned: BugPoints): BugRow["cases"] {
  return caseIds.map(caseId => ({ caseId, title: title.get(caseId) ?? `Case ${caseId}`, configurations: [...new Set((pinned.get(id)?.get(caseId) ?? []).map(p => p.configuration))] }))
}

// A work item a result names outside the Bug category, with its cases as a Bug's row has them.
export interface OtherRow {
  item: OtherItem
  cases: BugRow["cases"]
}

// The work items a result names outside the Bug category, in the order given, each with its cases.
export function otherRows(others: readonly OtherItem[], points: readonly Point[], results: readonly Result[]): OtherRow[] {
  const title = titles(points)
  const pinned = bugPoints(points, results)
  return others.map(item => ({ item, cases: casesOf(item.id, item.caseIds, title, pinned) }))
}

export const sameState = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

// The points whose results are associated with each Bug, by the Bug's id and then by case.
export type BugPoints = Map<number, Map<number, Point[]>>

export function bugPoints(points: readonly Point[], results: readonly Result[]): BugPoints {
  const byPoint = resultsByPoint(points, results)
  const map: BugPoints = new Map()
  const seen = new Set<number>()
  for (const p of points) {
    if (seen.has(p.id)) continue
    seen.add(p.id)
    for (const id of new Set((byPoint.get(p.id) ?? []).flatMap(r => r.bugIds))) {
      let cases = map.get(id)
      if (!cases) map.set(id, (cases = new Map()))
      pushTo(cases, p.caseId, p)
    }
  }
  return map
}

// Whether a Bug belongs to a point: a result of the point is associated with it, or no result of the
// point's case is and the Bug is linked to the case.
function isPointsBug(bug: Bug, p: Point, pinned: BugPoints): boolean {
  const ofCase = pinned.get(bug.id)?.get(p.caseId)
  return ofCase ? ofCase.some(q => q.id === p.id) : bug.caseIds.includes(p.caseId)
}

// Each failed or blocked point with a Bug of its own in the ready-for-retest state, owned by the
// point's tester, in the plan's order.
export function retestQueue(points: readonly Point[], bugs: readonly Bug[], readyForRetest: string, results: readonly Result[]): RetestRow[] {
  if (!readyForRetest.trim()) return []
  const pinned = bugPoints(points, results)
  const rows: RetestRow[] = []
  for (const p of points.filter(isHeld)) {
    const ready = bugs.filter(b => sameState(b.state, readyForRetest) && isPointsBug(b, p, pinned))
    if (ready.length) rows.push({ caseId: p.caseId, title: p.caseTitle, configuration: p.configuration, outcome: p.outcome, ...(p.outcomeName ? { outcomeName: p.outcomeName } : {}), bugs: ready, owner: p.tester })
  }
  return rows
}

// Why the retest queue stays empty whatever the Bugs do, or null: the plan names no ready-for-retest
// state, or one that none of the project's Bug states is. With no list of those states, the page
// cannot tell the second.
export function retestProblem(readyForRetest: string, bugStates: readonly string[] | null): string | null {
  if (!readyForRetest.trim()) {
    return "The project's Bug types have no state in the Resolved category, so the retest queue stays empty until the exit criteria name a Bug state for it."
  }
  if (!bugStates || bugStates.some(s => sameState(s, readyForRetest))) return null
  return `The project's Bug types have no state named ${readyForRetest.trim()}, so the retest queue stays empty until the exit criteria name one they have.`
}

// The Bugs the plan tests that would hold the go-live, each linked by Tests or Tested By to a case with
// a failed point, in id order. No result of this plan is associated with them, so the verdict leaves
// them out, and the band warns of them. A case that only relates to a Bug does not say it tests it.
export function linkedToFailing(underTest: readonly Bug[], points: readonly Point[], testLinks: ReadonlyMap<number, readonly number[]>, holding: Holding): Bug[] {
  const failing = new Set(points.filter(p => p.outcome === "failed").map(p => p.caseId))
  return underTest.filter(bug => holdsGoLive(bug, holding) && (testLinks.get(bug.id) ?? []).some(caseId => failing.has(caseId))).sort((a, b) => a.id - b.id)
}

// The first sentence of a comment: its first line, up to a full stop, a question mark or an exclamation
// mark followed by a space, trimmed.
export function firstSentence(comment: string): string {
  const line = comment.trim().split(/\r?\n/)[0] ?? ""
  return (line.split(/(?<=[.!?])\s+/)[0] ?? "").trim()
}

// Each blocked point and what it waits on, read from its latest result alone: each Bug that result
// links, an open one owned by the Bug's assignee and a Closed one by the point's tester, since only a
// rerun clears it; or, when it links none, the first sentence of its comment, owned by the tester. It
// never reads the case's links, which hold the Bugs of earlier rounds. Give it the results without
// roll-up runs, so a roll-up that records the outcome again does not hide the result's Bugs.
export function blockedList(points: readonly Point[], bugs: readonly Bug[], results: readonly Result[]): BlockedRow[] {
  const blocked = points.filter(p => p.outcome === "blocked")
  const byPoint = resultsByPoint(blocked, results)
  const byId = new Map(bugs.map(b => [b.id, b]))
  return blocked.map(p => {
    const latest = latestResult(byPoint.get(p.id) ?? [])
    const linked = [...new Set(latest?.bugIds ?? [])].flatMap(id => byId.get(id) ?? [])
    let waitsOn: WaitsOn[]
    if (linked.length) {
      waitsOn = linked.map(bug => ({ kind: "bug", bug, owner: isClosed(bug) ? p.tester : bug.assignedTo }))
    } else {
      const text = firstSentence(latest?.comment ?? "")
      waitsOn = [text ? { kind: "note", text, owner: p.tester } : { kind: "unknown", owner: p.tester }]
    }
    return { pointId: p.id, caseId: p.caseId, title: p.caseTitle, configuration: p.configuration, waitsOn }
  })
}
