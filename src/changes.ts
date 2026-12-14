// What changed since yesterday, and the plan by build and by configuration. Pure: no SDK, no DOM,
// no clock; the caller says when yesterday began.

import { countOutcomes, latestResult, needsFirst, pushTo, resultsByPoint, type Bug, type Counts, type Outcome, type Point, type Result } from "./model"

export interface OutcomeChange {
  pointId: number
  caseId: number
  title: string
  configuration: string
  // The outcome of the point's latest result before yesterday began, or not run with none.
  from: Outcome
  // The outcome of its latest result since.
  to: Outcome
  // The own names of those outcomes when counted as failed but not Failed, such as Inconclusive.
  fromName?: string
  toName?: string
  // When that latest result was completed, and its run and its id, so the page can link to it.
  at: string
  runId: number
  resultId: number
}

export interface BugChange {
  bug: Bug
  // Its state when yesterday began, or null for a Bug new since.
  from: string | null
  to: string
}

export interface BuildRow {
  build: { id: number; number: string } | null
  // The latest result of each point in the build.
  counts: Counts
  // The results left out, each replaced by a later result of the same point in the build.
  earlier: number
  // When its latest result was completed.
  last: string
}

export interface ConfigurationRow {
  configuration: string
  counts: Counts
}

export function runsSince(results: readonly Result[], since: string): number {
  return results.filter(r => r.completed >= since).length
}

const latest = (results: readonly Result[]) => results.reduce<Result | undefined>((a, r) => (!a || r.completed > a.completed ? r : a), undefined)

// Each point whose latest result since yesterday has a different outcome from its latest result
// before, latest first. A point run again with the same outcome has not changed.
export function outcomeChanges(results: readonly Result[], points: readonly Point[], since: string): OutcomeChange[] {
  const changes: OutcomeChange[] = []
  const byPoint = resultsByPoint(points, results)
  for (const p of points) {
    const own = byPoint.get(p.id) ?? []
    const now = latest(own.filter(r => r.completed >= since))
    if (!now) continue
    const before = latest(own.filter(r => r.completed < since))
    const from = before?.outcome ?? "notRun"
    if (from === now.outcome) continue
    changes.push({
      pointId: p.id, caseId: p.caseId, title: p.caseTitle, configuration: p.configuration, from, to: now.outcome,
      ...(before?.outcomeName ? { fromName: before.outcomeName } : {}), ...(now.outcomeName ? { toName: now.outcomeName } : {}),
      at: now.completed, runId: now.runId, resultId: now.id,
    })
  }
  return changes.sort((a, b) => (a.at === b.at ? a.pointId - b.pointId : a.at > b.at ? -1 : 1))
}

// Each Bug whose state differs from its state when yesterday began, new Bugs first, then in the order
// the Bugs are given. A Bug missing from the states before did not exist then.
export function bugChanges(bugs: readonly Bug[], statesBefore: ReadonlyMap<number, string>): BugChange[] {
  return bugs
    .map(bug => ({ bug, from: statesBefore.get(bug.id) ?? null, to: bug.state }))
    .filter(c => c.from !== c.to)
    .sort((a, b) => Number(a.from !== null) - Number(b.from !== null))
}

// The latest result of each point in each build, the build with the latest result first, and the
// results of no build last. A result with no point is the point of its case and configuration.
export function buildRows(results: readonly Result[]): BuildRow[] {
  const groups = new Map<string, Result[]>()
  for (const r of results) {
    const key = r.build ? `${r.build.id}` : ""
    pushTo(groups, key, r)
  }
  const rows = [...groups.values()].map(own => {
    const byPoint = new Map<string, Result[]>()
    for (const r of own) pushTo(byPoint, r.pointId === null ? `${r.caseId} ${r.configuration}` : `${r.pointId}`, r)
    const kept = [...byPoint.values()].map(list => latestResult(list)!)
    return { build: own[0].build, counts: countOutcomes(kept), earlier: own.length - kept.length, last: latest(own)!.completed }
  })
  return rows.sort((a, b) => Number(a.build === null) - Number(b.build === null) || (a.last > b.last ? -1 : a.last < b.last ? 1 : 0))
}

// The points of each configuration, the one with the most failed points first, then blocked, then not
// run, then in the order the plan first names it.
export function configurationRows(points: readonly Point[]): ConfigurationRow[] {
  const groups = new Map<string, Point[]>()
  for (const p of points) pushTo(groups, p.configuration, p)
  return [...groups].map(([configuration, own]) => ({ configuration, counts: countOutcomes(own) })).sort((a, b) => needsFirst(a.counts, b.counts))
}
