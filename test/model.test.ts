// The facts of a test plan and the counts drawn from them (src/model.ts). The plan is invented: a
// release with two suites, one case run in two configurations, and a history of runs.

import { describe, expect, it } from "vitest"

import { caseRuns, countOutcomes, inPlanOrder, outcomeNameOf, outcomeOf, passPercent, rollUpRuns, suiteRows, suiteTotals, withoutRollUps, type Point, type Result, type Suite } from "../src/model"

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

  it("keeps the name of an outcome counted as failed that is not Failed itself, by name or by number", () => {
    for (const name of ["Error", "Timeout", "Aborted", "Inconclusive", "Warning"]) expect(outcomeNameOf(name)).toBe(name)
    expect(outcomeNameOf("inconclusive")).toBe("Inconclusive")
    expect(outcomeNameOf(4)).toBe("Inconclusive")
    expect(outcomeNameOf(5)).toBe("Timeout")
    for (const name of ["Failed", "Passed", "Blocked", "NotApplicable", "NotExecuted", "constructor", "", undefined]) expect(outcomeNameOf(name)).toBeUndefined()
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

  it("lists each suite under its parent, the suites under each with the most failed points first", () => {
    expect(rows.map(r => [r.name, r.depth])).toEqual([
      ["Release 4", 0],
      ["Sign in", 1],
      ["Payment", 1],
      ["Saved cards", 2],
    ])
  })

  it("ranks the suites under a suite by failed, then blocked, then not run, counting the suites under each, then in the order Azure DevOps gives", () => {
    const suite = (id: number, name: string, parentId: number | null): Suite => ({ id, name, parentId, requirementId: null })
    const suites = [suite(1, "Top", null), suite(2, "A", 1), suite(3, "B", 1), suite(4, "C", 1), suite(5, "C one", 4), suite(6, "D", 1), suite(7, "E", 1)]
    const points = [
      point(21, 2, 201, "notRun"),
      point(22, 3, 202, "blocked"),
      point(23, 4, 203, "blocked"),
      point(24, 5, 204, "notRun"),
      point(25, 6, 205, "passed"),
      point(26, 7, 206, "notRun"),
      point(27, 7, 207, "notRun"),
    ]
    expect(suiteRows(suites, points, []).map(r => [r.name, r.depth])).toEqual([
      ["Top", 0],
      ["C", 1],
      ["C one", 2],
      ["B", 1],
      ["E", 1],
      ["A", 1],
      ["D", 1],
    ])
  })

  it("keeps each suite's place in the plan's tree, so the cases can keep the plan's order", () => {
    expect(rows.map(r => [r.name, r.order])).toEqual([
      ["Release 4", 0],
      ["Sign in", 3],
      ["Payment", 1],
      ["Saved cards", 2],
    ])
    expect(inPlanOrder(rows).map(r => r.name)).toEqual(["Release 4", "Payment", "Saved cards", "Sign in"])
    expect(rows.map(r => r.name)).toEqual(["Release 4", "Sign in", "Payment", "Saved cards"])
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
    expect(suiteTotals(rows).map(c => c.total)).toEqual([6, 3, 3, 1])
    expect(suiteTotals(rows)[0]).toEqual({ passed: 2, failed: 1, blocked: 1, notRun: 1, notApplicable: 1, total: 6 })
  })
})

describe("runs that only record again what other runs recorded", () => {
  const on = (id: number, runId: number, pointId: number | null, outcome: Result["outcome"], buildId: number | null, completed = "2026-12-02T15:00:00Z", configuration = "Chrome"): Result => ({
    id, runId, pointId, caseId: 101, outcome, completed, configuration, build: buildId === null ? null : { id: buildId, number: `4.2.${buildId}` }, comment: "", bugIds: [],
  })
  const aside = (results: Result[]) => [...rollUpRuns(results)].sort((a, b) => a - b)

  // Run 4 ran three points on build 7 and one failed; run 8 retested that one on build 8 and it passed.
  const real = [
    on(1, 4, 11, "failed", 7, "2026-12-01T15:00:00Z"), on(2, 4, 12, "passed", 7, "2026-12-01T15:00:00Z"), on(3, 4, 13, "passed", 7, "2026-12-01T15:00:00Z"),
    on(4, 8, 11, "passed", 8, "2026-12-02T15:00:00Z"),
  ]

  it("sets aside a run with the outcome another run has for every point, even with earlier times and a lower id than a run it repeats", () => {
    const noBuild = [on(5, 6, 11, "passed", null, "2026-12-01T09:00:00Z"), on(6, 6, 12, "passed", null, "2026-12-01T09:00:00Z"), on(7, 6, 13, "passed", null, "2026-12-01T09:00:00Z")]
    expect(aside([...real, ...noBuild])).toEqual([6])
    expect(withoutRollUps([...real, ...noBuild]).map(r => r.id)).toEqual([1, 2, 3, 4])
    const sameBuilds = [on(5, 6, 11, "passed", 8), on(6, 6, 12, "passed", 7), on(7, 6, 13, "passed", 7)]
    expect(aside([...real, ...sameBuilds])).toEqual([6])
  })

  it("keeps a retest of some of the points, even one that fails again on the same build", () => {
    expect(aside(real)).toEqual([])
    const again = [on(1, 4, 11, "failed", 7), on(2, 4, 12, "passed", 7), on(3, 5, 11, "failed", 7)]
    expect(aside(again)).toEqual([])
    expect(caseRuns(withoutRollUps(again)).get(101)).toEqual({ passed: 1, of: 3 })
  })

  it("keeps a run of every point on a build no other run had, or with an outcome no other run had", () => {
    const first = [on(1, 4, 11, "passed", 7), on(2, 4, 12, "passed", 7)]
    expect(aside([...first, on(3, 5, 11, "passed", 8), on(4, 5, 12, "passed", 8)])).toEqual([])
    expect(aside([...first, on(3, 5, 11, "passed", 7), on(4, 5, 12, "failed", 7)])).toEqual([])
  })

  it("keeps the older of two runs that record the same, and a plan's only run", () => {
    const first = [on(1, 4, 11, "passed", 7), on(2, 4, 12, "passed", 7)]
    expect(aside([...first, on(3, 5, 11, "passed", 7), on(4, 5, 12, "passed", 7)])).toEqual([5])
    expect(aside(first)).toEqual([])
  })

  // A team names a run as a roll-up with a name that starts with Roll-up.
  const named = (r: Result): Result => ({ ...r, namedRollUp: true })

  it("sets aside a run a team names as a roll-up, of only some points and with other outcomes, when another run has each of its points", () => {
    expect(aside([...real, named(on(5, 9, 12, "failed", null, "2026-12-03T15:00:00Z"))])).toEqual([9])
    expect(withoutRollUps([...real, named(on(5, 9, 12, "failed", null))]).map(r => r.id)).toEqual([1, 2, 3, 4])
  })

  it("keeps a run named as a roll-up that holds the only result of a point, and the older of two that do", () => {
    expect(aside([...real, named(on(5, 9, 12, "passed", null)), named(on(6, 9, 14, "passed", null))])).toEqual([])
    expect(aside([...real, named(on(5, 9, 14, "passed", null)), named(on(6, 10, 14, "passed", null))])).toEqual([10])
  })

  it("matches a result with no point by its case and configuration", () => {
    const first = [on(1, 4, null, "passed", 7), on(2, 4, null, "failed", 7, undefined, "Edge")]
    expect(aside([...first, on(3, 5, null, "passed", null), on(4, 5, null, "failed", null, undefined, "Edge")])).toEqual([5])
    expect(aside([...first, on(3, 5, null, "passed", null), on(4, 5, null, "passed", null, undefined, "Edge")])).toEqual([])
    expect(aside([...first, on(3, 5, null, "passed", null)])).toEqual([])
  })
})
