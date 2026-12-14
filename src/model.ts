// The facts of one test plan and the counts drawn from them. Pure: no SDK, no DOM, no clock.
// src/adapt.ts turns Azure DevOps responses into these shapes, so every rule here is tested
// on plain data.

export type Outcome = "passed" | "failed" | "blocked" | "notRun" | "notApplicable"

export interface Person {
  name: string
}

export interface Suite {
  id: number
  name: string
  // The suite this one sits under, or null at the plan's root.
  parentId: number | null
  // The requirement of a requirement-based suite, or null.
  requirementId: number | null
}

// One test case in one suite and one configuration, with its current outcome.
export interface Point {
  id: number
  suiteId: number
  caseId: number
  caseTitle: string
  configuration: string
  tester: Person | null
  outcome: Outcome
  // The name Azure DevOps gives an outcome counted as failed that is not Failed, such as Inconclusive.
  outcomeName?: string
}

// One result of one test run.
export interface Result {
  id: number
  runId: number
  pointId: number | null
  caseId: number
  outcome: Outcome
  // The name Azure DevOps gives an outcome counted as failed that is not Failed, such as Inconclusive.
  outcomeName?: string
  // When the result was completed, as an ISO 8601 time in UTC as toISOString writes it, so two
  // times compare as strings.
  completed: string
  configuration: string
  build: { id: number; number: string } | null
  comment: string
  // The work items this result is associated with: the Bugs the results read names, then any work item
  // of another type linked to the result.
  bugIds: number[]
  // Set when the name of the result's run starts with Roll-up, as a team names a roll-up run.
  namedRollUp?: true
  // The name of the result's run, when Azure DevOps gave one.
  runName?: string
  // The tester who ran the result and the account that last changed it, when Azure DevOps named them.
  runBy?: Person
  lastUpdatedBy?: Person
}

// Whether a run's name marks it as a roll-up: it starts with Roll-up, in any case.
export function namedAsRollUp(runName: string): boolean {
  return runName.trimStart().toLowerCase().startsWith("roll-up")
}

export type StateCategory = "Proposed" | "InProgress" | "Resolved" | "Completed" | "Removed"

export interface Bug {
  id: number
  // The work item type, such as Bug or Issue. A Bug with none is named Bug.
  type?: string
  title: string
  state: string
  // The category of its state in its work item type, which says whether it is Closed.
  stateCategory: StateCategory
  severity: number | null
  // The priority, 1 first, or null when the field is empty or the Bug's type has none. A Bug read
  // before 2.4.0 has none.
  priority?: number | null
  assignedTo: Person | null
  // The target date, as yyyy-mm-dd, or null.
  targetDate: string | null
  // The cases of the plan linked to this Bug, by a link or by a result associated with it.
  caseIds: number[]
  // The work item linked to the plan that this Bug is a child of, or null.
  under: number | null
  // The Acceptance Criteria, as the HTML Azure DevOps stores, or "" when the field is empty or the
  // Bug's type has none. A Bug read before 2.4.0 has none.
  acceptanceCriteria?: string
}

// The test plan itself.
export interface PlanInfo {
  id: number
  name: string
  // The plan's description as Azure DevOps holds it, often as HTML. The page makes it safe before it
  // shows it.
  description: string
  // The start and end dates, as yyyy-mm-dd, or null.
  startDate: string | null
  endDate: string | null
  iteration: string
  owner: Person | null
  // The id of the owner's account, when Azure DevOps gives it. Only that account records round dates.
  ownerId?: string
  // Whether the plan is Active rather than Inactive, the state a team sets when it closes the plan.
  active: boolean
}

// A work item linked to the plan, such as a task.
// A plan the picker offers, and whether it is active rather than inactive.
export interface PlanChoice {
  id: number
  name: string
  active: boolean
}

export interface LinkedItem {
  id: number
  type: string
  title: string
  state: string
  assignedTo: Person | null
}

// A work item a result of this plan names whose type is not one of the project's Bug types, such as a
// custom defect type, with the cases whose results name it. It does not hold the go-live.
export interface OtherItem extends LinkedItem {
  caseIds: number[]
}

export interface Counts {
  passed: number
  failed: number
  blocked: number
  notRun: number
  notApplicable: number
  total: number
}

export interface CaseRow {
  caseId: number
  title: string
  counts: Counts
  runs: Runs
}

export interface SuiteRow {
  id: number
  name: string
  depth: number
  requirementId: number | null
  counts: Counts
  cases: CaseRow[]
  // The suite's place in the plan's tree, 0 first, before the suites under each suite are ranked.
  order: number
}

// The suites in the plan's tree, so a list of cases keeps the plan's order while the Suites list
// ranks them.
export const inPlanOrder = (suites: readonly SuiteRow[]): SuiteRow[] => [...suites].sort((a, b) => a.order - b.order)

// A case's results that passed, out of those that passed, failed or were blocked.
export interface Runs {
  passed: number
  of: number
}

const FAILED = new Set(["failed", "error", "timeout", "aborted", "inconclusive", "warning"])

// The names of the Outcome enum of azure-devops-extension-api/TestPlan, by number.
const OUTCOME_NAMES = ["Unspecified", "None", "Passed", "Failed", "Inconclusive", "Timeout", "Aborted", "Blocked", "NotExecuted", "Warning", "Error", "NotApplicable", "Paused", "InProgress", "NotImpacted"]

// The outcomes counted as failed that keep their own name in lists, by the key outcomeOf reads.
const FAILED_NAMES = new Map([["error", "Error"], ["timeout", "Timeout"], ["aborted", "Aborted"], ["inconclusive", "Inconclusive"], ["warning", "Warning"]])

// The name of an outcome counted as failed that is not Failed itself, such as Inconclusive, so a list
// can show it while the counts sort it as failed. Nothing for any other outcome.
export function outcomeNameOf(name: string | number | undefined): string | undefined {
  return FAILED_NAMES.get((typeof name === "number" ? OUTCOME_NAMES[name] ?? "" : name ?? "").toLowerCase())
}

// Sorts an outcome as Azure DevOps names it, or as the number of its enum, into the five the page
// shows. A result that never ran, is running or is paused counts as not run.
export function outcomeOf(name: string | number | undefined): Outcome {
  const key = (typeof name === "number" ? OUTCOME_NAMES[name] ?? "" : name ?? "").toLowerCase()
  if (key === "passed") return "passed"
  if (FAILED.has(key)) return "failed"
  if (key === "blocked") return "blocked"
  if (key === "notapplicable") return "notApplicable"
  return "notRun"
}

// Whether a result is of a point: by its point id, or for a result with none, by its case and
// configuration.
export function isResultOf(point: Point, result: Result): boolean {
  return result.pointId !== null ? result.pointId === point.id : result.caseId === point.caseId && result.configuration === point.configuration
}

// Each point's results, by the point's id, in the order of the results, matched as isResultOf
// matches them. One pass over the results, so a rule that needs a point's results never walks every
// result for every point.
export function resultsByPoint(points: readonly Point[], results: readonly Result[]): Map<number, Result[]> {
  const byId = new Map<number, Result[]>()
  const byCase = new Map<string, Result[][]>()
  for (const p of points) {
    if (byId.has(p.id)) continue
    const own: Result[] = []
    byId.set(p.id, own)
    const key = `${p.caseId} ${p.configuration}`
    const lists = byCase.get(key)
    if (lists) lists.push(own)
    else byCase.set(key, [own])
  }
  for (const r of results) {
    if (r.pointId !== null) byId.get(r.pointId)?.push(r)
    else for (const own of byCase.get(`${r.caseId} ${r.configuration}`) ?? []) own.push(r)
  }
  return byId
}

// The latest of a point's results, the first of those completed at the same time.
export function latestResult(results: readonly Result[]): Result | undefined {
  let latest: Result | undefined
  for (const r of results) if (!latest || r.completed > latest.completed) latest = r
  return latest
}

// Adds an item to the list of its key, making the list when it is the key's first.
export function pushTo<K, V>(groups: Map<K, V[]>, key: K, item: V): void {
  const list = groups.get(key)
  if (list) list.push(item)
  else groups.set(key, [item])
}

// The runs that only record again what the other runs recorded, such as a roll-up made for a
// sign-off: a run with a result for every point the other runs have a result for, each with an
// outcome another run already has for that point, on the same build or with no build. It goes by
// what the runs hold, not when they were completed, since a roll-up can carry earlier times than the
// runs it repeats. Runs are weighed from the newest, against the runs not yet set aside, so of two
// runs that repeat each other the older stays. A run of only some of the points is never set aside,
// so a retest keeps its place in each case's runs. A run a team names as a roll-up is set aside when
// another run has a result for each of its points, whatever the outcomes, so it never hides a point's
// only result. Given the round of each run, a run in a round is weighed only against the runs of its
// own round, so a full rerun with the outcomes of the round before stays its own round.
export function rollUpRuns(results: readonly Result[], roundOf: ReadonlyMap<number, number> = new Map()): Set<number> {
  const keyOf = (r: Result) => (r.pointId !== null ? `point ${r.pointId}` : `case ${r.caseId} ${r.configuration}`)
  const byKey = new Map<string, Result[]>()
  const byRun = new Map<number, Result[]>()
  for (const r of results) {
    pushTo(byKey, keyOf(r), r)
    pushTo(byRun, r.runId, r)
  }
  const aside = new Set<number>()
  for (const runId of [...byRun.keys()].sort((a, b) => b - a)) {
    const own = byRun.get(runId)!
    const kept = (o: Result) => o.runId !== runId && !aside.has(o.runId)
    if (own.some(r => r.namedRollUp)) {
      if (own.every(r => byKey.get(keyOf(r))!.some(kept))) aside.add(runId)
      continue
    }
    const round = roundOf.get(runId)
    const peer = (o: Result) => kept(o) && (round === undefined || roundOf.get(o.runId) === round)
    const ran = [...byKey].filter(([, rs]) => rs.some(peer)).map(([key]) => key)
    if (ran.length === 0) continue
    const covered = new Set(own.map(keyOf))
    if (!ran.every(key => covered.has(key))) continue
    const repeats = own.every(r => byKey.get(keyOf(r))!.some(o => peer(o) && o.outcome === r.outcome && (r.build === null || o.build?.id === r.build.id)))
    if (repeats) aside.add(runId)
  }
  return aside
}

// The results less those of the runs that only record again what the other runs recorded.
export function withoutRollUps(results: readonly Result[]): Result[] {
  const aside = rollUpRuns(results)
  return results.filter(r => !aside.has(r.runId))
}

export function emptyCounts(): Counts {
  return { passed: 0, failed: 0, blocked: 0, notRun: 0, notApplicable: 0, total: 0 }
}

export function countOutcomes(items: readonly { outcome: Outcome }[]): Counts {
  const counts = emptyCounts()
  for (const item of items) {
    counts[item.outcome]++
    counts.total++
  }
  return counts
}

// The order of outcomes from worst to best, which puts what needs action first in each list of cases
// or points.
export const WORST_FIRST: readonly Outcome[] = ["failed", "blocked", "notRun", "passed", "notApplicable"]

// A case's worst outcome among its points, or not run when it has none.
export const worstOf = (c: Counts): Outcome => WORST_FIRST.find(o => c[o] > 0) ?? "notRun"

// The items with the worst outcome first, each outcome's items in the order given.
export function byWorst<T>(items: readonly T[], outcome: (item: T) => Outcome): T[] {
  return [...items].sort((a, b) => WORST_FIRST.indexOf(outcome(a)) - WORST_FIRST.indexOf(outcome(b)))
}

// Compares two rows of counts so the one with more failed points comes first, then more blocked,
// then more not run. Rows equal in all three compare as equal, so a sort keeps their order.
export function needsFirst(a: Counts, b: Counts): number {
  return b.failed - a.failed || b.blocked - a.blocked || b.notRun - a.notRun
}

// The whole percent that passed of the points that apply, rounded down so 99.9 never reads as 100.
export function passPercent(counts: Counts): number {
  const applicable = counts.total - counts.notApplicable
  return applicable === 0 ? 0 : Math.floor((counts.passed * 100) / applicable)
}

export function caseRuns(results: readonly Result[]): Map<number, Runs> {
  const runs = new Map<number, Runs>()
  for (const result of results) {
    const entry = runs.get(result.caseId) ?? { passed: 0, of: 0 }
    if (result.outcome === "passed" || result.outcome === "failed" || result.outcome === "blocked") entry.of++
    if (result.outcome === "passed") entry.passed++
    runs.set(result.caseId, entry)
  }
  return runs
}

// The suites in tree order, each with the counts of its own points and its cases. The suites under a
// suite go by failed points, most first, then blocked, then not run, each counting the suites under
// it, then in the order Azure DevOps gives them. A point whose suite the plan did not list, as when
// the suite was deleted while the page read the plan, counts under the plan's top suite, so the rows
// add up to the plan's counts.
export function suiteRows(suites: readonly Suite[], points: readonly Point[], results: readonly Result[]): SuiteRow[] {
  const ids = new Set(suites.map(s => s.id))
  const children = new Map<number | null, Suite[]>()
  for (const suite of suites) {
    const parent = suite.parentId !== null && ids.has(suite.parentId) ? suite.parentId : null
    pushTo(children, parent, suite)
  }
  const top = children.get(null)?.[0]?.id
  const bySuite = new Map<number, Point[]>()
  for (const p of points) pushTo(bySuite, ids.has(p.suiteId) || top === undefined ? p.suiteId : top, p)
  const own = new Map(suites.map(s => [s.id, countOutcomes(bySuite.get(s.id) ?? [])]))
  const totals = new Map<number, Counts>()
  // A suite's counts with those of every suite under it. A suite already on the path is a loop of
  // parents, so it adds nothing a second time.
  const totalOf = (id: number, path: Set<number>): Counts => {
    const known = totals.get(id)
    if (known) return known
    const total = { ...(own.get(id) ?? emptyCounts()) }
    path.add(id)
    for (const child of children.get(id) ?? []) {
      if (path.has(child.id)) continue
      const sub = totalOf(child.id, path)
      for (const key of Object.keys(total) as (keyof Counts)[]) total[key] += sub[key]
    }
    path.delete(id)
    totals.set(id, total)
    return total
  }
  // Each suite's place in the plan's tree, taken before the ranking below reorders it.
  const place = new Map<number, number>()
  const walk = (suite: Suite) => {
    if (place.has(suite.id)) return
    place.set(suite.id, place.size)
    for (const child of children.get(suite.id) ?? []) walk(child)
  }
  for (const root of children.get(null) ?? []) walk(root)
  for (const suite of suites) walk(suite)
  for (const list of children.values()) list.sort((a, b) => needsFirst(totalOf(a.id, new Set()), totalOf(b.id, new Set())))
  const runs = caseRuns(results)
  const rows: SuiteRow[] = []
  const seen = new Set<number>()
  const visit = (suite: Suite, depth: number) => {
    if (seen.has(suite.id)) return
    seen.add(suite.id)
    const mine = bySuite.get(suite.id) ?? []
    rows.push({ id: suite.id, name: suite.name, depth, requirementId: suite.requirementId, counts: own.get(suite.id) ?? countOutcomes(mine), cases: caseRows(mine, runs), order: place.get(suite.id) ?? place.size })
    for (const child of children.get(suite.id) ?? []) visit(child, depth + 1)
  }
  for (const root of children.get(null) ?? []) visit(root, 0)
  // A suite caught in a loop of parents reaches no root, so it goes at the top rather than nowhere.
  for (const suite of suites) visit(suite, 0)
  return rows
}

// Each suite's counts with the counts of every suite under it, for the suite's own row. The rows are
// in tree order, so a suite's descendants are the rows after it that sit deeper.
export function suiteTotals(rows: readonly SuiteRow[]): Counts[] {
  return rows.map((row, i) => {
    const total = { ...row.counts }
    for (let j = i + 1; j < rows.length && rows[j].depth > row.depth; j++) {
      for (const key of Object.keys(total) as (keyof Counts)[]) total[key] += rows[j].counts[key]
    }
    return total
  })
}

function caseRows(points: readonly Point[], runs: Map<number, Runs>): CaseRow[] {
  const byCase = new Map<number, Point[]>()
  for (const point of points) pushTo(byCase, point.caseId, point)
  return [...byCase].map(([caseId, own]) => ({
    caseId,
    title: own[0].caseTitle,
    counts: countOutcomes(own),
    runs: runs.get(caseId) ?? { passed: 0, of: 0 },
  }))
}
