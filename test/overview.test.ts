// The whole overview of one plan (src/overview.ts), worked out from the invented sample plan that the
// preview shows.

import { describe, expect, it } from "vitest"

import { DEFAULT_SETTINGS } from "../src/gonogo"
import { overview } from "../src/overview"
import { SAMPLE_SINCE, samplePlan } from "../src/sample"

describe("the overview of the sample plan", () => {
  const o = overview(samplePlan(), DEFAULT_SETTINGS, SAMPLE_SINCE)

  it("counts the points and gives the verdict with the Bugs that hold it", () => {
    expect(o.counts).toEqual({ passed: 6, failed: 3, blocked: 3, notRun: 1, notApplicable: 1, total: 14 })
    expect(o.passPercent).toBe(46)
    expect(o.gonogo.verdict).toBe("noGo")
    expect(o.holding.map(b => b.bug.id)).toEqual([201, 203])
  })

  it("ranks every Bug and fills what is needed", () => {
    expect(o.bugs.map(b => b.bug.id)).toEqual([201, 203, 202, 205, 204])
    expect(o.retest.map(r => [r.caseId, r.configuration])).toEqual([[103, "Chrome"], [103, "Edge"], [109, "Chrome"]])
    expect(o.blocked.map(b => [b.caseId, b.waitsOn[0].kind, b.waitsOn[0].owner?.name])).toEqual([
      [103, "bug", "Developer A"],
      [104, "bug", "Developer B"],
      [111, "note", "Tester A"],
    ])
  })

  it("forecasts from the trend to the end date", () => {
    expect(o.forecast).toMatchObject({ date: "2026-12-11", passed: 9, applicable: 13 })
  })

  it("fills since yesterday, builds and configurations", () => {
    expect(o.runsSince).toBe(6)
    expect(o.outcomeChanges.map(c => [c.pointId, c.from, c.to])).toEqual([[3, "passed", "failed"], [7, "notRun", "blocked"], [13, "failed", "passed"], [14, "notRun", "blocked"]])
    expect(o.bugChanges?.map(c => [c.bug.id, c.from, c.to])).toEqual([[205, null, "New"], [201, "Active", "Resolved"], [203, "New", "Active"]])
    expect(o.builds.map(b => b.build?.number)).toEqual(["4.2.3", "4.2.2", "4.2.1"])
    expect(o.configurations.map(c => [c.configuration, c.counts.passed, c.counts.total])).toEqual([["Chrome", 4, 11], ["Edge", 2, 3]])
  })

  it("has no forecast and no Bug changes when Analytics or yesterday's states could not be read", () => {
    const facts = { ...samplePlan(), trend: null, bugStatesBefore: null }
    const bare = overview(facts, DEFAULT_SETTINGS, SAMPLE_SINCE)
    expect(bare.forecast).toBeNull()
    expect(bare.bugChanges).toBeNull()
  })
})
