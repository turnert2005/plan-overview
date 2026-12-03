// The facts of a test plan and the counts drawn from them (src/model.ts). The plan is invented: a
// release with two suites, one case run in two configurations, and a history of runs.

import { describe, expect, it } from "vitest"

import { caseRuns, countOutcomes, outcomeOf, passPercent, suiteRows, suiteTotals, type Point, type Result, type Suite } from "../src/model"

const SUITES: Suite[] = [
  { id: 1, name: "Release 4", parentId: null, requirementId: null },
  { id: 3, name: "Payment", parentId: 1, requirementId: null },
  { id: 2, name: "Sign in", parentId: 1, requirementId: 7 },
  { id: 4, name: "Saved cards", parentId: 3, requirementId: null },
]

const point = (id: number, suiteId: number, caseId: number, outcome: Point["outcome"], configuration = "Chrome"): Point => ({
  id, suiteId, caseId, caseTitle: `Case ${caseId}`, configuration, tester: { name: "Tester A" }, outcome,
})

const POINTS: Point[] = [
  point(11, 2, 101, "passed"),
  point(12, 2, 102, "failed"),
  point(13, 2, 102, "passed", "Edge"),
  point(14, 3, 103, "blocked"),
  point(15, 3, 104, "notRun"),
  point(16, 4, 105, "notApplicable"),
]

const result = (id: number, caseId: number, outcome: Result["outcome"], completed: string): Result => ({
  id, runId: id, pointId: null, caseId, outcome, completed, configuration: "Chrome", build: null, comment: "", bugIds: [],
})

const RESULTS: Result[] = [
  result(1, 101, "passed", "2026-11-30T15:00:00Z"),
  result(2, 101, "failed", "2026-12-01T15:00:00Z"),
  result(3, 101, "passed", "2026-12-02T15:00:00Z"),
  result(4, 102, "failed", "2026-12-02T16:00:00Z"),
  result(5, 103, "blocked", "2026-12-02T17:00:00Z"),
  result(6, 104, "notRun", "2026-12-02T18:00:00Z"),
]

describe("an outcome as Azure DevOps names it", () => {
  it("sorts each name into passed, failed, blocked, not run or not applicable", () => {
    expect(outcomeOf("Passed")).toBe("passed")
    expect(outcomeOf("passed")).toBe("passed")
    for (const name of ["Failed", "Error", "Timeout", "Aborted", "Inconclusive", "Warning"]) expect(outcomeOf(name)).toBe("failed")
    expect(outcomeOf("Blocked")).toBe("blocked")
    expect(outcomeOf("NotApplicable")).toBe("notApplicable")
    for (const name of ["Unspecified", "None", "NotExecuted", "InProgress", "Paused", "NotImpacted", "", undefined]) expect(outcomeOf(name)).toBe("notRun")
  })

  // The SDK's REST client asks for enumsAsNumbers, so a test point's outcome arrives as the number of
  // the Outcome enum of azure-devops-extension-api/TestPlan.
  it("sorts each number of the Outcome enum the same way", () => {
    expect(outcomeOf(2)).toBe("passed")
    for (const n of [3, 4, 5, 6, 9, 10]) expect(outcomeOf(n)).toBe("failed")
    expect(outcomeOf(7)).toBe("blocked")
    expect(outcomeOf(11)).toBe("notApplicable")
    for (const n of [0, 1, 8, 12, 13, 14, 99]) expect(outcomeOf(n)).toBe("notRun")
  })
})

describe("counting outcomes", () => {
  it("counts each outcome of a list of points, and the total", () => {
    expect(countOutcomes(POINTS)).toEqual({ passed: 2, failed: 1, blocked: 1, notRun: 1, notApplicable: 1, total: 6 })
  })

  it("gives the share that passed of the points that apply, rounded down", () => {
    expect(passPercent(countOutcomes(POINTS))).toBe(40)
    expect(passPercent({ passed: 2, failed: 1, blocked: 0, notRun: 0, notApplicable: 0, total: 3 })).toBe(66)
    expect(passPercent(countOutcomes([]))).toBe(0)
  })
})

describe("a case's runs", () => {
  it("counts the results that passed of those that passed, failed or were blocked", () => {
    const runs = caseRuns(RESULTS)
    expect(runs.get(101)).toEqual({ passed: 2, of: 3 })
    expect(runs.get(102)).toEqual({ passed: 0, of: 1 })
    expect(runs.get(103)).toEqual({ passed: 0, of: 1 })
    // A result that did not run counts in neither number.
    expect(runs.get(104)).toEqual({ passed: 0, of: 0 })
  })
})

describe("the rows of the Outcomes section", () => {
  const rows = suiteRows(SUITES, POINTS, RESULTS)

  it("lists the suites in tree order, each child under its parent, in the order Azure DevOps gives", () => {
    expect(rows.map(r => [r.name, r.depth])).toEqual([
      ["Release 4", 0],
      ["Payment", 1],
      ["Saved cards", 2],
      ["Sign in", 1],
    ])
  })

  it("counts the points of each suite on its own row", () => {
    expect(rows.find(r => r.name === "Sign in")?.counts).toEqual({ passed: 2, failed: 1, blocked: 0, notRun: 0, notApplicable: 0, total: 3 })
    expect(rows.find(r => r.name === "Release 4")?.counts.total).toBe(0)
  })

  it("lists each case of a suite once, with its points' outcomes and its runs", () => {
    const signIn = rows.find(r => r.name === "Sign in")!
    expect(signIn.requirementId).toBe(7)
    expect(signIn.cases).toEqual([
      { caseId: 101, title: "Case 101", counts: { passed: 1, failed: 0, blocked: 0, notRun: 0, notApplicable: 0, total: 1 }, runs: { passed: 2, of: 3 } },
      { caseId: 102, title: "Case 102", counts: { passed: 1, failed: 1, blocked: 0, notRun: 0, notApplicable: 0, total: 2 }, runs: { passed: 0, of: 1 } },
    ])
  })

  it("keeps a suite whose parent the plan does not hold, at the top", () => {
    const orphan = suiteRows([{ id: 9, name: "Loose", parentId: 99, requirementId: null }], [], [])
    expect(orphan.map(r => [r.name, r.depth])).toEqual([["Loose", 0]])
  })

  it("totals each suite with the suites under it, for the suite's row", () => {
    expect(suiteTotals(rows).map(c => c.total)).toEqual([6, 3, 1, 3])
    expect(suiteTotals(rows)[0]).toEqual({ passed: 2, failed: 1, blocked: 1, notRun: 1, notApplicable: 1, total: 6 })
  })
})
