// The whole overview of one plan (src/overview.ts), worked out from the invented sample plan that the
// preview shows.

import { describe, expect, it } from "vitest"

import { DEFAULT_SETTINGS } from "../src/gonogo"
import type { Result } from "../src/model"
import { overview, type PlanFacts } from "../src/overview"
import { SAMPLE_SINCE, samplePlan } from "../src/sample"

// The sample plan with one more run that records again the latest result of each point on its own
// build, as a roll-up run for a sign-off does.
function rolledUp(): PlanFacts {
  const facts = samplePlan()
  const latest = new Map<number, Result>()
  for (const r of facts.results) if (r.pointId !== null && (latest.get(r.pointId)?.completed ?? "") < r.completed) latest.set(r.pointId, r)
  const rollUp = [...latest.values()].map((r, i) => ({ ...r, id: 900 + i, runId: 9, runName: "Sign-off copy", completed: "2026-12-03T18:00:00.000Z", comment: "", bugIds: [] }))
  return { ...facts, results: [...facts.results, ...rollUp] }
}

describe("the overview of the sample plan", () => {
  const o = overview(samplePlan(), DEFAULT_SETTINGS, SAMPLE_SINCE)

  it("counts the points and gives the verdict with the Bugs that hold it", () => {
    expect(o.counts).toEqual({ passed: 6, failed: 3, blocked: 3, notRun: 1, notApplicable: 1, total: 14 })
    expect(o.passPercent).toBe(46)
    expect(o.gonogo.verdict).toBe("noGo")
    expect(o.holding.map(b => b.bug.id)).toEqual([203, 208, 205, 201])
  })

  it("ranks every Bug and fills what is needed", () => {
    // Bug 201 waits for a retest, so it follows the open Bugs, and the open ones go by priority.
    expect(o.bugs.map(b => b.bug.id)).toEqual([203, 202, 208, 205, 201, 204])
    // Bug 201 was found on Chrome only, so the blocked Edge point of case 103 neither waits for a
    // retest nor waits on it, and with no comment its tester owns finding out what it waits on.
    expect(o.retest.map(r => [r.caseId, r.configuration])).toEqual([[103, "Chrome"], [109, "Chrome"]])
    expect(o.blocked.map(b => [b.caseId, b.waitsOn[0].kind, b.waitsOn[0].owner?.name])).toEqual([
      [103, "unknown", "Tester A"],
      [104, "bug", "Developer B"],
      [111, "note", "Tester A"],
    ])
  })

  it("puts what needs action first in every other list", () => {
    expect(o.underTest.map(b => b.bug.id)).toEqual([207, 206])
    expect(o.underTest[0].cases.map(c => c.caseId)).toEqual([111, 106])
    expect(o.waiting.map(w => [w.caseId, w.outcome])).toEqual([[102, "failed"], [101, "passed"], [110, "passed"]])
    expect(o.suites.map(s => s.name)).toEqual(["Checkout release", "Payment", "Saved cards", "Sign in"])
  })

  it("groups the points not run by the reason on their case, and gives No reason recorded to a case with no tag", () => {
    expect(o.reasons).toEqual([{ reason: "Waiting on test data", points: 1, cases: [{ caseId: 105, title: "Pay in two parts", configurations: ["Chrome"] }] }])
    const untagged = overview({ ...samplePlan(), notRunReasons: undefined }, DEFAULT_SETTINGS, SAMPLE_SINCE)
    expect(untagged.reasons.map(g => [g.reason, g.points])).toEqual([[null, 1]])
  })

  it("gives the Bugs under test that a failing case tests, and the Bugs a blocked point waits on, in the order of their Bugs sections", () => {
    const facts = samplePlan()
    // Both Bugs under test hold at severity 2 and a case with a failed point tests them.
    const testLinks = new Map([[206, [103]], [207, [103]]])
    const underTest = facts.underTest.map(b => ({ ...b, severity: 2 }))
    const linked = overview({ ...facts, testLinks, underTest }, DEFAULT_SETTINGS, SAMPLE_SINCE)
    expect(linked.linkedToFailing.map(b => b.id)).toEqual([207, 206])
    const results = facts.results.map(r => (r.pointId === 7 && r.bugIds.length ? { ...r, bugIds: [201, 203] } : r))
    const blocked = overview({ ...facts, results }, DEFAULT_SETTINGS, SAMPLE_SINCE).blocked.find(b => b.caseId === 104)!
    expect(blocked.waitsOn.map(w => (w.kind === "bug" ? w.bug.id : w.kind))).toEqual([203, 201])
  })

  it("counts the outcomes whose latest result waits for review", () => {
    expect(o.review).toEqual({ waiting: 3, of: 12, passed: 2, failed: 1, blocked: 0 })
  })

  it("holds the default verdict while an outcome waits for review", () => {
    expect(o.gonogo.criteria[4]).toEqual({
      criterion: { kind: "waiting", atMost: 0 }, met: false, rule: "No outcome waits for review.", actual: "3 outcomes wait for review.",
    })
  })

  it("forecasts from the trend to the end date", () => {
    expect(o.forecast).toMatchObject({ date: "2026-12-11", passed: 9, applicable: 13 })
  })

  it("fills since yesterday, builds and configurations", () => {
    expect(o.runsSince).toBe(6)
    expect(o.outcomeChanges.map(c => [c.pointId, c.from, c.to])).toEqual([[3, "passed", "failed"], [7, "notRun", "blocked"], [13, "failed", "passed"], [14, "notRun", "blocked"]])
    expect(o.bugChanges?.map(c => [c.bug.id, c.from, c.to])).toEqual([[205, null, "New"], [203, "New", "Active"], [201, "Active", "Resolved"]])
    expect(o.builds.map(b => b.build?.number)).toEqual(["4.2.3", "4.2.2", "4.2.1"])
    expect(o.configurations.map(c => [c.configuration, c.counts.passed, c.counts.total])).toEqual([["Chrome", 4, 11], ["Edge", 2, 3]])
  })

  it("leaves out a run that only records again each point's latest result, such as a roll-up for a sign-off", () => {
    const rolled = overview(rolledUp(), DEFAULT_SETTINGS, SAMPLE_SINCE)
    expect(rolled.runsSince).toBe(6)
    expect(rolled.rolledUpSince).toBe(12)
    expect(rolled.builds).toEqual(o.builds)
    expect(rolled.suites).toEqual(o.suites)
    expect(rolled.outcomeChanges).toEqual(o.outcomeChanges)
    expect(rolled.blocked).toEqual(o.blocked)
    expect(rolled.review).toEqual(o.review)
    expect(rolled.counts).toEqual(o.counts)
    expect(rolled.bugs).toEqual(o.bugs)
  })

  // As the review of 2026-12-07 recorded it: a roll-up of only some points, with a comment of its own.
  it("leaves out a run a team names as a roll-up, so the blocked list does not show its comment", () => {
    const facts = samplePlan()
    const latest = new Map<number, Result>()
    for (const r of facts.results) if (r.pointId !== null && (latest.get(r.pointId)?.completed ?? "") < r.completed) latest.set(r.pointId, r)
    const rollUp = [2, 14].map((pointId, i) => ({ ...latest.get(pointId)!, id: 950 + i, runId: 10, runName: "Roll-up for sign-off", completed: "2026-12-03T18:00:00.000Z", comment: "Roll-up for sign-off.", bugIds: [], namedRollUp: true as const }))
    const rolled = overview({ ...facts, results: [...facts.results, ...rollUp] }, DEFAULT_SETTINGS, SAMPLE_SINCE)
    expect(rolled.blocked).toEqual(o.blocked)
    expect(rolled.blocked.find(b => b.caseId === 111)?.waitsOn[0]).toMatchObject({ kind: "note", text: "Waiting for a test voucher from the payments team" })
    expect(rolled.rolledUpSince).toBe(2)
    expect(rolled.builds).toEqual(o.builds)
    expect(rolled.outcomeChanges).toEqual(o.outcomeChanges)
  })

  it("counts a Bug's cases by each point's latest result, and by Tests or Tested By when that result links no Bug", () => {
    const facts = samplePlan()
    const related = { ...facts, bugs: facts.bugs.map(b => b.id === 202 ? { ...b, caseIds: [102, 111] } : b) }
    expect(overview(related, DEFAULT_SETTINGS, SAMPLE_SINCE).bugs.find(r => r.bug.id === 202)?.held).toBe(1)
    const tested = overview({ ...related, testLinks: new Map([[202, [102, 111]]]) }, DEFAULT_SETTINGS, SAMPLE_SINCE)
    expect(tested.bugs.find(r => r.bug.id === 202)?.held).toBe(2)
    expect(tested.bugs.find(r => r.bug.id === 203)?.held).toBe(1)
    // A Bug under test keeps counting the failed or blocked cases linked to it, by any link.
    expect(tested.underTest.find(r => r.bug.id === 207)?.held).toBe(1)
  })

  it("puts the runs in rounds by their names, and counts a Bug's earlier failures that pass now once two rounds have results", () => {
    expect(o.rounds.by).toBe("names")
    expect(o.rounds.rows.map(r => [r.round, r.runs, r.cases, r.passed, r.failed, r.blocked])).toEqual([[1, 2, 7, 4, 3, 0], [2, 1, 6, 3, 1, 2]])
    expect(o.rounds.current).toBe(2)
    expect(o.rounds.cases.map(c => [c.caseId, c.movement])).toEqual([
      [102, "newlyFailing"], [104, "firstRun"], [111, "firstRun"], [103, "notRerun"], [109, "notRerun"], [108, "notRerun"],
      [110, "fixed"], [101, "stillPassing"], [107, "stillPassing"],
    ])
    expect(o.rounds.neverRun).toBe(2)
    // Bug 204 failed case 110 in round 1, and the case passes now.
    expect(o.bugs.find(r => r.bug.id === 204)?.earlierPassing).toBe(1)
    expect(o.bugs.find(r => r.bug.id === 201)?.earlierPassing).toBe(0)
    // With one round, no Bug counts its earlier failures.
    const one = samplePlan()
    const single = overview({ ...one, results: one.results.map(r => ({ ...r, runName: "UAT round 1" })) }, DEFAULT_SETTINGS, SAMPLE_SINCE)
    expect(single.rounds.rows.map(r => r.round)).toEqual([1])
    expect(single.bugs.every(r => r.earlierPassing === 0)).toBe(true)
  })

  it("weighs a full rerun against the runs of its own round, so it stays its round", () => {
    const facts = samplePlan()
    const latest = new Map<number, Result>()
    for (const r of facts.results) if (r.pointId !== null && (latest.get(r.pointId)?.completed ?? "") < r.completed) latest.set(r.pointId, r)
    const rerun = [...latest.values()].map((r, i) => ({ ...r, id: 970 + i, runId: 11, runName: "UAT round 3", completed: "2026-12-03T18:00:00.000Z", comment: "", bugIds: [] }))
    const rounds = overview({ ...facts, results: [...facts.results, ...rerun] }, DEFAULT_SETTINGS, SAMPLE_SINCE).rounds
    expect(rounds.aside.size).toBe(0)
    expect(rounds.current).toBe(3)
  })

  it("has no forecast and no Bug changes when Analytics or yesterday's states could not be read", () => {
    const facts = { ...samplePlan(), trend: null, bugStatesBefore: null }
    const bare = overview(facts, DEFAULT_SETTINGS, SAMPLE_SINCE)
    expect(bare.forecast).toBeNull()
    expect(bare.bugChanges).toBeNull()
  })
})

describe("each case's results", () => {
  it("keeps each case's results, those of roll-up runs among them, oldest first", () => {
    const o = overview(rolledUp(), DEFAULT_SETTINGS, SAMPLE_SINCE)
    expect(o.caseResults.get(101)!.map(r => r.runId)).toEqual([1, 2, 3, 9, 9])
    expect(o.caseResults.get(103)!.map(r => r.id)).toEqual([3, 8, 9, 902, 907])
    expect(o.caseResults.has(105)).toBe(false)
  })
})
