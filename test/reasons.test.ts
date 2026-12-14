// Why each point not run has not run, from a tag on its Test Case (src/reasons.ts). Every name and
// reason here is invented; none comes from a real organization.

import { describe, expect, it } from "vitest"

import type { Outcome, Point } from "../src/model"
import { notRunReasons, reasonOfTags } from "../src/reasons"

const point = (id: number, caseId: number, outcome: Outcome, configuration = "Chrome"): Point => ({
  id, suiteId: 1, caseId, caseTitle: `Case ${caseId}`, configuration, tester: null, outcome,
})

describe("the reason a case's tags give", () => {
  it("reads a tag that starts Not run: in any case, with the spaces around its reason trimmed", () => {
    expect(reasonOfTags("Not run: Waiting on test data")).toBe("Waiting on test data")
    expect(reasonOfTags("Smoke; not RUN:   Device on loan  ; Regression")).toBe("Device on loan")
  })

  it("gives none for no tags, other tags, a tag with nothing after its colon or one that only looks alike", () => {
    expect(reasonOfTags(undefined)).toBeNull()
    expect(reasonOfTags("")).toBeNull()
    expect(reasonOfTags(42)).toBeNull()
    expect(reasonOfTags("Smoke; Regression")).toBeNull()
    expect(reasonOfTags("Not run:   ; Smoke")).toBeNull()
    expect(reasonOfTags("Not running: Waiting; Note: not run: Waiting; Not run Waiting")).toBeNull()
  })

  it("joins two or more reasons in alphabetical order with and, each once", () => {
    expect(reasonOfTags("Not run: Waiting on test data; Smoke; Not run: Device on loan")).toBe("Device on loan and Waiting on test data")
    expect(reasonOfTags("Not run: Waiting; Not run: Access; Not run: Build missing")).toBe("Access, Build missing and Waiting")
    expect(reasonOfTags("Not run: Waiting; Not run:Waiting")).toBe("Waiting")
  })
})

describe("the points not run by reason", () => {
  it("puts No reason recorded first, then the most points, then alphabetical order", () => {
    const points = [
      point(1, 101, "notRun"), point(2, 102, "notRun"), point(3, 103, "notRun"), point(4, 104, "notRun"),
      point(5, 105, "notRun"), point(6, 106, "notRun"), point(7, 107, "notRun"),
    ]
    const reasons = new Map([[101, "Waiting on test data"], [102, "Device on loan"], [103, "Waiting on test data"], [105, "Access"], [107, "Build missing"]])
    expect(notRunReasons(points, reasons).map(g => [g.reason, g.points])).toEqual([
      [null, 2], ["Waiting on test data", 2], ["Access", 1], ["Build missing", 1], ["Device on loan", 1],
    ])
  })

  it("lists each reason's cases in the plan's order, each once with the configurations of its points", () => {
    const points = [point(1, 103, "notRun", "Edge"), point(2, 101, "notRun"), point(3, 103, "notRun"), point(4, 103, "notRun", "Edge")]
    const reasons = new Map([[101, "Waiting"], [103, "Waiting"]])
    expect(notRunReasons(points, reasons)).toEqual([{
      reason: "Waiting",
      points: 4,
      cases: [{ caseId: 103, title: "Case 103", configurations: ["Edge", "Chrome"] }, { caseId: 101, title: "Case 101", configurations: ["Chrome"] }],
    }])
  })

  it("gives a point with an outcome or one not applicable no reason, and none when every point has run", () => {
    const points = [point(1, 101, "passed"), point(2, 102, "failed"), point(3, 103, "blocked"), point(4, 104, "notApplicable"), point(5, 101, "notRun")]
    const reasons = new Map([[101, "Waiting"], [102, "Waiting"], [103, "Waiting"], [104, "Waiting"]])
    expect(notRunReasons(points, reasons).map(g => [g.reason, g.points, g.cases.map(c => c.caseId)])).toEqual([["Waiting", 1, [101]]])
    expect(notRunReasons(points.slice(0, 4), reasons)).toEqual([])
  })
})
