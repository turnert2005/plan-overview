// What the plan still needs: the Bugs ranked by the cases they hold, the retest queue and the blocked
// cases, each with who owns the next step. Pure: no SDK, no DOM, no clock.

import { holdsGoLive, isClosed } from "./gonogo"
import type { Bug, Outcome, Person, Point, Result } from "./model"

export interface BugRow {
  bug: Bug
  // Whether it holds the go-live at the plan's level.
  holds: boolean
  // The cases of the plan it fails.
  cases: { caseId: number; title: string }[]
  // How many of those cases have a failed or blocked point, or 0 when the Bug is Closed.
  held: number
}

export interface RetestRow {
  caseId: number
  title: string
  configuration: string
  outcome: Outcome
  // The case's Bugs in the ready-for-retest state.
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
// severity with no severity last, then by id.
export function rankBugs(bugs: readonly Bug[], points: readonly Point[], maxSeverity: number | null): BugRow[] {
  const title = titles(points)
  const heldCases = new Set(points.filter(isHeld).map(p => p.caseId))
  const rows = bugs.map(bug => ({
    bug,
    holds: holdsGoLive(bug, maxSeverity),
    cases: bug.caseIds.map(caseId => ({ caseId, title: title.get(caseId) ?? `Case ${caseId}` })),
    held: isClosed(bug) ? 0 : bug.caseIds.filter(id => heldCases.has(id)).length,
  }))
  const severity = (b: Bug) => b.severity ?? Number.MAX_SAFE_INTEGER
  return rows.sort((a, b) =>
    b.held - a.held || Number(isClosed(a.bug)) - Number(isClosed(b.bug)) || severity(a.bug) - severity(b.bug) || a.bug.id - b.bug.id)
}

const sameState = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

// Each failed or blocked point whose case links a Bug in the ready-for-retest state, owned by the
// point's tester, in the plan's order.
export function retestQueue(points: readonly Point[], bugs: readonly Bug[], readyForRetest: string): RetestRow[] {
  const rows: RetestRow[] = []
  for (const p of points.filter(isHeld)) {
    const ready = bugs.filter(b => b.caseIds.includes(p.caseId) && sameState(b.state, readyForRetest))
    if (ready.length) rows.push({ caseId: p.caseId, title: p.caseTitle, configuration: p.configuration, outcome: p.outcome, bugs: ready, owner: p.tester })
  }
  return rows
}

// Each blocked point and what it waits on: its case's open Bugs, each owned by the Bug's assignee, or
// with none, the comment of its latest result, owned by its tester.
export function blockedList(points: readonly Point[], bugs: readonly Bug[], results: readonly Result[]): BlockedRow[] {
  return points.filter(p => p.outcome === "blocked").map(p => {
    const open = bugs.filter(b => b.caseIds.includes(p.caseId) && !isClosed(b))
    let waitsOn: WaitsOn[]
    if (open.length) {
      waitsOn = open.map(bug => ({ kind: "bug", bug, owner: bug.assignedTo }))
    } else {
      const text = latestResult(p, results)?.comment.trim() ?? ""
      waitsOn = [text ? { kind: "note", text, owner: p.tester } : { kind: "unknown", owner: p.tester }]
    }
    return { pointId: p.id, caseId: p.caseId, title: p.caseTitle, configuration: p.configuration, waitsOn }
  })
}

// The point's latest result: by its point id, or for a result with none, by its case and configuration.
export function latestResult(point: Point, results: readonly Result[]): Result | undefined {
  let latest: Result | undefined
  for (const r of results) {
    const mine = r.pointId !== null ? r.pointId === point.id : r.caseId === point.caseId && r.configuration === point.configuration
    if (mine && (!latest || r.completed > latest.completed)) latest = r
  }
  return latest
}
