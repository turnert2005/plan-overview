// Since yesterday, and builds and configurations (src/changes.ts). Every case, Bug, build and person
// here is invented.

import { describe, expect, it } from "vitest"

import { bugChanges, buildRows, configurationRows, outcomeChanges, runsSince } from "../src/changes"
import type { Bug, Point, Result } from "../src/model"

const point = (id: number, caseId: number, outcome: Point["outcome"], configuration = "Chrome"): Point => ({
  id, suiteId: 1, caseId, caseTitle: `Case ${caseId}`, configuration, tester: { name: "Tester A" }, outcome,
})

const result = (id: number, pointId: number | null, caseId: number, outcome: Result["outcome"], completed: string, build: string | null = null, configuration = "Chrome"): Result => ({
  id, runId: 1, pointId, caseId, outcome, completed, configuration, comment: "", bugIds: [],
  build: build === null ? null : { id: Number(build.split(".").join("")), number: build },
})

const bug = (id: number, state: string): Bug => ({
  id, title: `Bug ${id}`, state, stateCategory: "InProgress", severity: 2, assignedTo: null, targetDate: null, caseIds: [101], under: null,
})

const SINCE = "2026-12-02T09:00:00.000Z"

const POINTS = [
  point(1, 101, "passed"),
  point(2, 102, "failed"),
  point(3, 103, "blocked"),
  point(4, 104, "passed"),
  point(5, 105, "passed", "Edge"),
]

describe("the outcomes that changed since yesterday", () => {
  const results = [
    result(1, 1, 101, "failed", "2026-12-01T10:00:00.000Z"),
    result(2, 1, 101, "passed", "2026-12-02T10:00:00.000Z"),
    result(3, 2, 102, "passed", "2026-12-01T10:00:00.000Z"),
    result(4, 2, 102, "blocked", "2026-12-02T11:00:00.000Z"),
    result(5, 2, 102, "failed", "2026-12-02T12:00:00.000Z"),
    result(6, 3, 103, "blocked", "2026-12-01T10:00:00.000Z"),
    result(7, 3, 103, "blocked", "2026-12-02T10:00:00.000Z"),
    result(8, 4, 104, "passed", "2026-12-02T13:00:00.000Z"),
    result(9, null, 105, "passed", "2026-12-02T14:00:00.000Z", null, "Edge"),
  ]
  const changes = outcomeChanges(results, POINTS, SINCE)

  it("gives each point's outcome before the day and its latest since, latest first", () => {
    expect(changes.map(c => [c.pointId, c.from, c.to, c.at])).toEqual([
      [5, "notRun", "passed", "2026-12-02T14:00:00.000Z"],
      [4, "notRun", "passed", "2026-12-02T13:00:00.000Z"],
      [2, "passed", "failed", "2026-12-02T12:00:00.000Z"],
      [1, "failed", "passed", "2026-12-02T10:00:00.000Z"],
    ])
  })

  it("keeps the name of an outcome counted as failed, such as Inconclusive", () => {
    const named = { ...result(10, 4, 104, "failed", "2026-12-02T15:00:00.000Z"), outcomeName: "Inconclusive" }
    const before = { ...result(11, 4, 104, "failed", "2026-12-01T15:00:00.000Z"), outcomeName: "Timeout" }
    expect(outcomeChanges([named], POINTS, SINCE)[0]).toMatchObject({ from: "notRun", to: "failed", toName: "Inconclusive" })
    expect(outcomeChanges([before, result(12, 4, 104, "passed", "2026-12-02T15:00:00.000Z")], POINTS, SINCE)[0]).toMatchObject({ from: "failed", fromName: "Timeout", to: "passed" })
  })

  it("leaves out a point run again with the same outcome", () => {
    expect(changes.some(c => c.pointId === 3)).toBe(false)
  })

  it("names the case, configuration and result of each change", () => {
    expect(changes[0]).toMatchObject({ caseId: 105, title: "Case 105", configuration: "Edge", runId: 1, resultId: 9 })
  })

  it("counts the results completed since yesterday", () => {
    expect(runsSince(results, SINCE)).toBe(6)
    expect(runsSince([], SINCE)).toBe(0)
  })
})

describe("the Bugs that changed since yesterday", () => {
  it("gives each Bug's state then and now, with a Bug new since yesterday first", () => {
    const now = [bug(11, "Resolved"), bug(12, "Active"), bug(13, "New"), bug(14, "Closed")]
    const before = new Map([[11, "Active"], [12, "Active"], [14, "Resolved"]])
    expect(bugChanges(now, before).map(c => [c.bug.id, c.from, c.to])).toEqual([
      [13, null, "New"],
      [11, "Active", "Resolved"],
      [14, "Resolved", "Closed"],
    ])
  })

  it("keeps the order of the Bugs it is given after the new ones, so it follows the Bugs section", () => {
    const now = [bug(14, "Closed"), bug(13, "New"), bug(11, "Resolved"), bug(15, "New")]
    const before = new Map([[11, "Active"], [14, "Resolved"]])
    expect(bugChanges(now, before).map(c => c.bug.id)).toEqual([13, 15, 14, 11])
  })
})

describe("builds", () => {
  it("counts the results of each build, latest build first, with results of no build last", () => {
    const rows = buildRows([
      result(1, 1, 101, "passed", "2026-12-01T10:00:00.000Z", "1.0.1"),
      result(2, 2, 102, "failed", "2026-12-01T11:00:00.000Z", "1.0.1"),
      result(3, 1, 101, "passed", "2026-12-02T10:00:00.000Z", "1.0.2"),
      result(4, 3, 103, "blocked", "2026-11-30T10:00:00.000Z"),
    ])
    expect(rows.map(r => [r.build?.number ?? null, r.counts.passed, r.counts.failed, r.counts.blocked, r.counts.total, r.last])).toEqual([
      ["1.0.2", 1, 0, 0, 1, "2026-12-02T10:00:00.000Z"],
      ["1.0.1", 1, 1, 0, 2, "2026-12-01T11:00:00.000Z"],
      [null, 0, 0, 1, 1, "2026-11-30T10:00:00.000Z"],
    ])
  })

  it("counts each point once in each build, at its latest result there, and how many earlier results it leaves out", () => {
    const rows = buildRows([
      result(1, 1, 101, "failed", "2026-12-01T10:00:00.000Z", "1.0.1"),
      result(2, 1, 101, "passed", "2026-12-01T12:00:00.000Z", "1.0.1"),
      result(3, 2, 102, "failed", "2026-12-01T11:00:00.000Z", "1.0.1"),
      result(4, 1, 101, "passed", "2026-12-02T10:00:00.000Z", "1.0.2"),
      result(5, null, 103, "notRun", "2026-11-29T10:00:00.000Z"),
      result(6, null, 103, "blocked", "2026-11-30T10:00:00.000Z"),
      result(7, null, 103, "passed", "2026-11-30T11:00:00.000Z", null, "Edge"),
    ])
    expect(rows.map(r => [r.build?.number ?? null, r.counts.passed, r.counts.failed, r.counts.blocked, r.counts.notRun, r.counts.total, r.earlier, r.last])).toEqual([
      ["1.0.2", 1, 0, 0, 0, 1, 0, "2026-12-02T10:00:00.000Z"],
      ["1.0.1", 1, 1, 0, 0, 2, 1, "2026-12-01T12:00:00.000Z"],
      [null, 1, 0, 1, 0, 2, 1, "2026-11-30T11:00:00.000Z"],
    ])
  })
})

describe("configurations", () => {
  it("counts the points of each configuration, in the plan's order", () => {
    expect(configurationRows(POINTS).map(r => [r.configuration, r.counts.passed, r.counts.total])).toEqual([
      ["Chrome", 2, 4],
      ["Edge", 1, 1],
    ])
  })

  it("ranks the configurations by failed, then blocked, then not run, most first, then in the plan's order", () => {
    const points = [
      point(1, 101, "passed", "Chrome"),
      point(2, 101, "notRun", "Edge"),
      point(3, 101, "blocked", "Safari"),
      point(4, 102, "failed", "Firefox"),
      point(5, 102, "blocked", "Mobile"),
      point(6, 102, "notRun", "Mobile"),
      point(7, 103, "notRun", "Tablet"),
    ]
    expect(configurationRows(points).map(r => r.configuration)).toEqual(["Firefox", "Mobile", "Safari", "Edge", "Tablet", "Chrome"])
  })
})
