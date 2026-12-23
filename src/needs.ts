// What the plan still needs: the Bugs ranked by the cases they hold, the retest queue and the blocked
// cases, each with who owns the next step. Pure: no SDK, no DOM, no clock.

import { holdsGoLive, isClosed, type Holding } from "./gonogo"
import { byWorst, latestResult, pushTo, resultsByPoint, WORST_FIRST, type Bug, type OtherItem, type Outcome, type Person, type Point, type Result, type StateCategory } from "./model"

export interface BugRow {
  bug: Bug
  // Whether it holds the go-live at the plan's level.
  holds: boolean
  // The cases of the plan it fails, each with the configurations of the points whose results found it,
  // none when it is only linked to the case.
  cases: { caseId: number; title: string; configurations: string[] }[]
  // How many cases it holds failed or blocked, or 0 when the Bug is Closed.
  held: number
  // The cases that count, worst first and then in the plan's order, or none when the Bug is Closed.
  heldCases: GapCase[]
  // How many cases it failed in a round before the current one whose every such point passes now, or 0
  // without such a round.
  earlierPassing: number
  // The cases that count, in the plan's order.
  passingNow: GapCase[]
  // What it does today, as the newest failed result that links it and has a comment says it, or null
  // when no such result says it or the Bug is Closed.
  today: Today | null
}

// A case a Bug's count holds, with the configurations of the points it counts and their worst outcome.
export interface GapCase {
  caseId: number
  title: string
  outcome: Outcome
  configurations: string[]
}

// The comment of a failed result, trimmed and otherwise word for word, with the result's case,
// configuration and completed time.
export interface Today {
  comment: string
  caseId: number
  title: string
  configuration: string
  completed: string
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

// The Bugs open first, then those in the plan's ready-for-retest state, then Closed ones, each group
// by priority with no priority last, then by the cases each holds failed or blocked, most first, then
// by id. When the plan names no ready-for-retest state, every Bug that is not Closed is open. Give it
// the results that found the Bugs, so each case names its configurations. Given what to count by, a
// Bug holds the cases whose failed or blocked point's latest result links it, or, when that result
// links no Bug or there is none, the cases that link it by Tests or Tested By; without it, a Bug holds
// every failed or blocked case linked to it. What a Bug does today comes from the results it counts
// by, so a roll-up run never says it, or from the results given when there are none to count by.
export function rankBugs(
  bugs: readonly Bug[], points: readonly Point[], holding: Holding, results: readonly Result[] = [], by?: HeldBy, readyForRetest = "",
): BugRow[] {
  const title = titles(points)
  const order = caseOrder(points)
  const at = planOrder(points)
  const pinned = bugPoints(points, results)
  const held = by ? heldByLatest(points, by) : heldByLinks(bugs, points)
  const earlier = by?.rounds ? earlierPassing(points, by.ran, by.rounds) : new Map<number, Map<number, Point[]>>()
  const said = newestSaid(by?.ran ?? results, title, points)
  const rows = bugs.map(bug => {
    const closed = isClosed(bug)
    const heldCases = closed ? [] : gapCases(held.get(bug.id), title, at)
    const passingNow = gapCases(earlier.get(bug.id), title, at)
    return {
      bug,
      holds: holdsGoLive(bug, holding),
      cases: casesOf(bug.id, bug.caseIds, title, order, pinned),
      held: heldCases.length,
      heldCases,
      earlierPassing: passingNow.length,
      passingNow,
      today: closed ? null : said.get(bug.id) ?? null,
    }
  })
  const ready = readyForRetest.trim()
  const group = (b: Bug) => (isClosed(b) ? 2 : ready && sameState(b.state, ready) ? 1 : 0)
  const priority = (b: Bug) => b.priority ?? Number.MAX_SAFE_INTEGER
  return rows.sort((a, b) => group(a.bug) - group(b.bug) || priority(a.bug) - priority(b.bug) || b.held - a.held || a.bug.id - b.bug.id)
}

// Each case's place among the plan's cases: by the worst outcome of its points, then by its first
// point in the plan's order.
function caseOrder(points: readonly Point[]): Map<number, number> {
  const worst = new Map<number, Outcome>()
  for (const p of points) {
    const was = worst.get(p.caseId)
    if (was === undefined || WORST_FIRST.indexOf(p.outcome) < WORST_FIRST.indexOf(was)) worst.set(p.caseId, p.outcome)
  }
  return new Map(byWorst([...worst.keys()], id => worst.get(id) ?? "notRun").map((id, i) => [id, i]))
}

// Each case's first point in the plan's order, with a case outside the plan last.
function planOrder(points: readonly Point[]): (caseId: number) => number {
  const first = new Map<number, number>()
  points.forEach((p, i) => first.has(p.caseId) || first.set(p.caseId, i))
  return caseId => first.get(caseId) ?? points.length
}

// The cases of a Bug's count, each with the configurations of its points counted, once each, and their
// worst outcome, worst first and then in the plan's order.
function gapCases(cases: ReadonlyMap<number, readonly Point[]> | undefined, title: ReadonlyMap<number, string>, at: (caseId: number) => number): GapCase[] {
  const rows = [...(cases ?? [])].map(([caseId, held]) => ({
    caseId,
    title: title.get(caseId) ?? `Case ${caseId}`,
    outcome: WORST_FIRST.find(o => held.some(p => p.outcome === o)) ?? "notRun",
    configurations: [...new Set(held.map(p => p.configuration))],
  }))
  return byWorst(rows.sort((a, b) => at(a.caseId) - at(b.caseId)), r => r.outcome)
}

// The comment of the newest failed result that links each work item and has one, by the item's id:
// the latest completed, then the highest result id. Its configuration is its point's, since Azure DevOps
// names a result's configuration by id alone, and the result's own only when it has no point.
function newestSaid(results: readonly Result[], title: ReadonlyMap<number, string>, points: readonly Point[]): Map<number, Today> {
  const configOf = new Map(points.map(p => [p.id, p.configuration]))
  const newest = new Map<number, Result>()
  for (const r of results) {
    if (r.outcome !== "failed" || !r.comment.trim()) continue
    for (const id of r.bugIds) {
      const was = newest.get(id)
      if (!was || r.completed > was.completed || (r.completed === was.completed && r.id > was.id)) newest.set(id, r)
    }
  }
  return new Map([...newest].map(([id, r]) => [id, { comment: r.comment.trim(), caseId: r.caseId, title: title.get(r.caseId) ?? `Case ${r.caseId}`, configuration: (r.pointId !== null ? configOf.get(r.pointId) : undefined) || r.configuration, completed: r.completed }]))
}

// The failed or blocked points of the cases linked to each Bug, by the Bug's id and then by case.
function heldByLinks(bugs: readonly Bug[], points: readonly Point[]): BugPoints {
  const heldPoints = new Map<number, Point[]>()
  for (const p of points.filter(isHeld)) pushTo(heldPoints, p.caseId, p)
  return new Map(bugs.map(bug => [bug.id, new Map(bug.caseIds.flatMap(id => (heldPoints.has(id) ? [[id, heldPoints.get(id) ?? []] as const] : [])))]))
}

// The failed or blocked points each work item holds, by its id and then by case: those whose latest
// result links the item as a Bug, or, when that result links none, those whose case links the item by
// Tests or Tested By.
function heldByLatest(points: readonly Point[], by: HeldBy): BugPoints {
  const held: BugPoints = new Map()
  const linking = new Map<number, number[]>()
  for (const [id, caseIds] of by.testLinks) for (const caseId of caseIds) pushTo(linking, caseId, id)
  const heldPoints = points.filter(isHeld)
  const byPoint = resultsByPoint(heldPoints, by.ran)
  for (const p of heldPoints) {
    const latest = latestResult(byPoint.get(p.id) ?? [])
    const linked = (latest?.bugIds ?? []).filter(id => !by.others?.has(id))
    for (const id of linked.length ? linked : linking.get(p.caseId) ?? []) {
      let cases = held.get(id)
      if (!cases) held.set(id, (cases = new Map()))
      pushTo(cases, p.caseId, p)
    }
  }
  return held
}

// The cases each Bug failed in a round before the current one whose every point that failed so, with
// a result that links the Bug, passes now, each with those points, by the Bug's id and then by case.
function earlierPassing(points: readonly Point[], ran: readonly Result[], rounds: NonNullable<HeldBy["rounds"]>): BugPoints {
  const byPoint = resultsByPoint(points, ran)
  // Each Bug's cases, each with the points that failed so.
  const cases: BugPoints = new Map()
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
      pushTo(ofBug, p.caseId, p)
    }
  }
  return new Map([...cases].map(([id, ofBug]) => [id, new Map([...ofBug].filter(([, failed]) => failed.every(p => p.outcome === "passed")))]))
}

// Each case with its title and the configurations of the points whose results name the work item, in
// the order of the plan's cases, with a case outside the plan last.
function casesOf(id: number, caseIds: readonly number[], title: ReadonlyMap<number, string>, order: ReadonlyMap<number, number>, pinned: BugPoints): BugRow["cases"] {
  const at = (caseId: number) => order.get(caseId) ?? order.size
  return [...caseIds].sort((a, b) => at(a) - at(b)).map(caseId => ({ caseId, title: title.get(caseId) ?? `Case ${caseId}`, configurations: [...new Set((pinned.get(id)?.get(caseId) ?? []).map(p => p.configuration))] }))
}

// A work item a result names outside the Bug category, with its cases as a Bug's row has them.
export interface OtherRow {
  item: OtherItem
  cases: BugRow["cases"]
}

// The work items a result names outside the Bug category, those with the most cases first, then by id,
// each with its cases. The page knows no state category for their types, so it cannot rank them as
// Bugs.
export function otherRows(others: readonly OtherItem[], points: readonly Point[], results: readonly Result[]): OtherRow[] {
  const title = titles(points)
  const order = caseOrder(points)
  const pinned = bugPoints(points, results)
  return others
    .map(item => ({ item, cases: casesOf(item.id, item.caseIds, title, order, pinned) }))
    .sort((a, b) => b.cases.length - a.cases.length || a.item.id - b.item.id)
}

export const sameState = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

// One state in the totals that open the Bugs section: how many Bugs are in it, by severity, severity 1
// first and none last, and in all.
export interface StateTally {
  state: string
  bySeverity: Map<number | null, number>
  total: number
}

// The steps of a Bug's workflow, in order, by the category of its state.
const STEPS: readonly StateCategory[] = ["Proposed", "InProgress", "Resolved", "Completed", "Removed"]

// The Bugs by state, in the order of the workflow: by the step its category gives, new, in progress,
// resolved, Closed and then removed, then within a step by the project's order of its Bug states when
// the page read them, a state the project lacks after those it has, then by name.
export function bugsByState(bugs: readonly Bug[], states?: readonly string[] | null): StateTally[] {
  const rows = new Map<string, { tally: StateTally; step: number }>()
  for (const bug of bugs) {
    const row = rows.get(bug.state) ?? { tally: { state: bug.state, bySeverity: new Map(), total: 0 }, step: STEPS.length }
    row.step = Math.min(row.step, STEPS.indexOf(bug.stateCategory))
    row.tally.bySeverity.set(bug.severity, (row.tally.bySeverity.get(bug.severity) ?? 0) + 1)
    row.tally.total++
    rows.set(bug.state, row)
  }
  const place = (state: string) => {
    const at = states?.findIndex(s => sameState(s, state)) ?? -1
    return at < 0 ? Number.MAX_SAFE_INTEGER : at
  }
  const severity = (s: number | null) => s ?? Number.MAX_SAFE_INTEGER
  return [...rows.values()]
    .sort((a, b) => a.step - b.step || place(a.tally.state) - place(b.tally.state) || a.tally.state.localeCompare(b.tally.state))
    .map(({ tally }) => ({ ...tally, bySeverity: new Map([...tally.bySeverity].sort((a, b) => severity(a[0]) - severity(b[0]))) }))
}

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
// point's tester, the failed points first, then the blocked, each in the plan's order. A point's Bugs
// keep the order they are given.
export function retestQueue(points: readonly Point[], bugs: readonly Bug[], readyForRetest: string, results: readonly Result[]): RetestRow[] {
  if (!readyForRetest.trim()) return []
  const pinned = bugPoints(points, results)
  const rows: RetestRow[] = []
  for (const p of points.filter(isHeld)) {
    const ready = bugs.filter(b => sameState(b.state, readyForRetest) && isPointsBug(b, p, pinned))
    if (ready.length) rows.push({ caseId: p.caseId, title: p.caseTitle, configuration: p.configuration, outcome: p.outcome, ...(p.outcomeName ? { outcomeName: p.outcomeName } : {}), bugs: ready, owner: p.tester })
  }
  return byWorst(rows, r => r.outcome)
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
// a failed point, in the order they are given. No result of this plan is associated with them, so the verdict leaves
// them out, and the band warns of them. A case that only relates to a Bug does not say it tests it.
export function linkedToFailing(underTest: readonly Bug[], points: readonly Point[], testLinks: ReadonlyMap<number, readonly number[]>, holding: Holding): Bug[] {
  const failing = new Set(points.filter(p => p.outcome === "failed").map(p => p.caseId))
  return underTest.filter(bug => holdsGoLive(bug, holding) && (testLinks.get(bug.id) ?? []).some(caseId => failing.has(caseId)))
}

// The first sentence of a comment: its first line, up to a full stop, a question mark or an exclamation
// mark followed by a space, trimmed.
export function firstSentence(comment: string): string {
  const line = comment.trim().split(/\r?\n/)[0] ?? ""
  return (line.split(/(?<=[.!?])\s+/)[0] ?? "").trim()
}

// Each blocked point and what it waits on, read from its latest result alone: each Bug that result
// links, an open one owned by the Bug's assignee and a Closed one by the point's tester, since only a
// rerun clears it; or, when it links none, the first sentence of its comment, owned by the tester. The
// Bugs keep the order they are given, not the order the result links them. It never reads the case's
// links, which hold the Bugs of earlier rounds. Give it the results without roll-up runs, so a roll-up
// that records the outcome again does not hide the result's Bugs.
export function blockedList(points: readonly Point[], bugs: readonly Bug[], results: readonly Result[]): BlockedRow[] {
  const blocked = points.filter(p => p.outcome === "blocked")
  const byPoint = resultsByPoint(blocked, results)
  return blocked.map(p => {
    const latest = latestResult(byPoint.get(p.id) ?? [])
    const ids = new Set(latest?.bugIds ?? [])
    const linked = bugs.filter(b => ids.has(b.id))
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
