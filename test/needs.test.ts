// What the plan still needs (src/needs.ts): the Bugs ranked by the cases they hold, the retest queue
// and the blocked cases, each with its owner. Every case, Bug and person here is invented.

import { describe, expect, it } from "vitest"

import { blockedList, bugsByState, linkedToFailing, otherRows, rankBugs, retestProblem, retestQueue } from "../src/needs"
import type { Bug, OtherItem, Point, Result } from "../src/model"

const point = (id: number, caseId: number, outcome: Point["outcome"], configuration = "Chrome", tester = "Tester A"): Point => ({
  id, suiteId: 1, caseId, caseTitle: `Case ${caseId}`, configuration, tester: { name: tester }, outcome,
})

const bug = (id: number, severity: number | null, state: string, stateCategory: Bug["stateCategory"], caseIds: number[], assignee = "Developer A"): Bug => ({
  id, title: `Bug ${id}`, state, stateCategory, severity, assignedTo: { name: assignee }, targetDate: null, caseIds, under: null,
})

// A Bug with a priority, 1 first, or none.
const ranked = (b: Bug, priority: number | null): Bug => ({ ...b, priority })

const result = (id: number, pointId: number | null, caseId: number, outcome: Result["outcome"], completed: string, comment = "", bugIds: number[] = []): Result => ({
  id, runId: 1, pointId, caseId, outcome, completed, configuration: "Chrome", build: null, comment, bugIds,
})

const POINTS = [
  point(1, 101, "failed"),
  point(2, 101, "blocked", "Edge"),
  point(3, 102, "failed", "Chrome", "Tester B"),
  point(4, 103, "passed"),
  point(5, 104, "blocked", "Chrome", "Tester B"),
  point(6, 105, "blocked"),
  point(7, 106, "notRun"),
]

describe("the Bugs, ranked by the cases they hold", () => {
  const bugs = [
    bug(11, 3, "Active", "InProgress", [102]),
    bug(12, 2, "Resolved", "Resolved", [101, 102]),
    bug(13, 1, "Active", "InProgress", [102]),
    bug(14, 1, "Closed", "Completed", [101, 102, 103]),
    bug(15, null, "New", "Proposed", [103]),
  ]
  const rows = rankBugs(bugs, POINTS, { maxSeverity: 2, noSeverity: true })

  it("ranks open Bugs before Closed ones, then by cases held failed or blocked, then by id, and never by severity", () => {
    expect(rows.map(r => r.bug.id)).toEqual([12, 11, 13, 15, 14])
  })

  it("counts the cases a Bug holds, not its points, and counts none for a Closed Bug", () => {
    expect(rows.map(r => r.held)).toEqual([2, 1, 1, 0, 0])
  })

  it("lists the cases each Bug fails, with their titles", () => {
    expect(rows[0].cases).toEqual([{ caseId: 101, title: "Case 101", configurations: [] }, { caseId: 102, title: "Case 102", configurations: [] }])
    expect(rows[4].cases.map(c => c.caseId)).toEqual([101, 102, 103])
  })

  it("marks which Bugs do not meet the exit criteria at the plan's level", () => {
    expect(rows.map(r => [r.bug.id, r.holds])).toEqual([[12, true], [11, false], [13, true], [15, true], [14, false]])
    expect(rankBugs(bugs, POINTS, null).every(r => !r.holds)).toBe(true)
    expect(rankBugs(bugs, POINTS, { maxSeverity: 2, noSeverity: false }).find(r => r.bug.id === 15)?.holds).toBe(false)
  })

  it("names a case the plan's points do not hold by its id", () => {
    expect(rankBugs([bug(16, 2, "Active", "InProgress", [999])], POINTS, { maxSeverity: 2, noSeverity: true })[0].cases).toEqual([{ caseId: 999, title: "Case 999", configurations: [] }])
  })

  it("names the configurations of the points whose results found the Bug, once each, in the plan's order", () => {
    const points = [point(41, 107, "failed", "Config A"), point(42, 107, "passed", "Config B"), point(43, 107, "failed", "Config C"), point(44, 108, "failed", "Config B")]
    const results = [
      result(141, 43, 107, "failed", "2026-12-01T10:00:00Z", "", [17]),
      result(142, 43, 107, "failed", "2026-12-02T10:00:00Z", "", [17]),
      result(143, 41, 107, "failed", "2026-12-02T10:00:00Z", "", [17, 18]),
      result(144, 42, 107, "passed", "2026-12-02T10:00:00Z"),
    ]
    const rows = rankBugs([bug(17, 2, "Active", "InProgress", [107, 108]), bug(18, 3, "Active", "InProgress", [107])], points, { maxSeverity: 2, noSeverity: true }, results)
    expect(rows.find(r => r.bug.id === 17)!.cases).toEqual([
      { caseId: 107, title: "Case 107", configurations: ["Config A", "Config C"] },
      { caseId: 108, title: "Case 108", configurations: [] },
    ])
    expect(rows.find(r => r.bug.id === 18)!.cases[0].configurations).toEqual(["Config A"])
  })
})

// A result of a given run, for the rounds a Bug's cases look back on.
const runResult = (id: number, runId: number, pointId: number, caseId: number, outcome: Result["outcome"], completed: string, bugIds: number[] = []): Result => ({
  ...result(id, pointId, caseId, outcome, completed, "", bugIds), runId,
})

describe("a Bug's cases, by each point's latest result", () => {
  const holding = { maxSeverity: 2, noSeverity: true }
  const DAY1 = "2026-12-01T10:00:00Z"
  const DAY2 = "2026-12-08T10:00:00Z"
  const DAY3 = "2026-12-09T10:00:00Z"
  const heldOf = (rows: ReturnType<typeof rankBugs>) => Object.fromEntries(rows.map(r => [r.bug.id, r.held]))

  it("counts a case under the Bugs its failed or blocked point's latest result links, and not an earlier result's", () => {
    const points = [point(51, 121, "failed")]
    const ran = [runResult(151, 1, 51, 121, "failed", DAY1, [61]), runResult(152, 2, 51, 121, "failed", DAY2, [62])]
    const bugs = [bug(61, 2, "Active", "InProgress", [121]), bug(62, 2, "Active", "InProgress", [121])]
    const rows = rankBugs(bugs, points, holding, ran, { ran, testLinks: new Map([[61, [121]]]) })
    expect(heldOf(rows)).toEqual({ 61: 0, 62: 1 })
    expect(rows.map(r => r.bug.id)).toEqual([62, 61])
  })

  it("falls back to the Bugs the case links by Tests or Tested By only when the latest result links no Bug", () => {
    const points = [point(51, 121, "failed"), point(52, 122, "blocked"), point(53, 123, "failed")]
    const ran = [runResult(151, 1, 51, 121, "failed", DAY1), runResult(153, 1, 53, 123, "failed", DAY1, [62])]
    const bugs = [bug(61, 2, "Active", "InProgress", [121, 122, 123]), bug(62, 2, "Active", "InProgress", [123])]
    const testLinks = new Map([[61, [121, 122, 123]]])
    expect(heldOf(rankBugs(bugs, points, holding, ran, { ran, testLinks }))).toEqual({ 61: 2, 62: 1 })
  })

  it("never falls back to a case that only relates to a Bug", () => {
    const points = [point(51, 121, "failed")]
    const ran = [runResult(151, 1, 51, 121, "failed", DAY1)]
    expect(heldOf(rankBugs([bug(63, 2, "Active", "InProgress", [121])], points, holding, ran, { ran, testLinks: new Map() }))).toEqual({ 63: 0 })
  })

  it("takes a work item outside the Bug category as no Bug, so the case falls back to its links", () => {
    const points = [point(51, 121, "failed")]
    const ran = [runResult(151, 1, 51, 121, "failed", DAY1, [71])]
    const rows = rankBugs([bug(61, 2, "Active", "InProgress", [121])], points, holding, ran, { ran, testLinks: new Map([[61, [121]]]), others: new Set([71]) })
    expect(heldOf(rows)).toEqual({ 61: 1 })
  })

  it("counts each case once, however many of its points hold it, and none for a passed point or a Closed Bug", () => {
    const points = [point(51, 121, "failed"), point(52, 121, "blocked", "Edge"), point(53, 122, "passed"), point(54, 123, "failed")]
    const ran = [
      runResult(151, 1, 51, 121, "failed", DAY1, [61]),
      runResult(152, 1, 52, 121, "blocked", DAY1, [61]),
      runResult(153, 1, 53, 122, "passed", DAY1, [61]),
      runResult(154, 1, 54, 123, "failed", DAY1, [64]),
    ]
    const bugs = [bug(61, 2, "Active", "InProgress", [121, 122]), bug(64, 1, "Closed", "Completed", [123])]
    const rows = rankBugs(bugs, points, holding, ran, { ran, testLinks: new Map() })
    expect(heldOf(rows)).toEqual({ 61: 1, 64: 0 })
    expect(rows.map(r => r.bug.id)).toEqual([61, 64])
  })

  it("keeps the case list of the Bug as it was", () => {
    const points = [point(51, 121, "failed")]
    const ran = [runResult(151, 1, 51, 121, "failed", DAY1, [61]), runResult(152, 2, 51, 121, "failed", DAY2, [62])]
    const bugs = [bug(61, 2, "Active", "InProgress", [121])]
    expect(rankBugs(bugs, points, holding, ran, { ran, testLinks: new Map() })[0].cases).toEqual([{ caseId: 121, title: "Case 121", configurations: ["Chrome"] }])
  })

  it("counts the cases a Bug failed in an earlier round whose every such point passes now", () => {
    const points = [
      point(51, 121, "passed"), point(52, 121, "passed", "Edge"),
      point(53, 122, "passed"), point(54, 122, "failed", "Edge"),
      point(55, 123, "passed"),
      point(56, 124, "passed"),
      point(57, 125, "passed"),
    ]
    const ran = [
      runResult(151, 1, 51, 121, "failed", DAY1, [61]), runResult(152, 2, 51, 121, "passed", DAY2),
      runResult(153, 1, 52, 121, "failed", DAY1, [61]), runResult(154, 2, 52, 121, "passed", DAY2),
      runResult(155, 1, 53, 122, "failed", DAY1, [61]), runResult(156, 2, 53, 122, "passed", DAY2),
      runResult(157, 1, 54, 122, "failed", DAY1, [61]), runResult(158, 2, 54, 122, "failed", DAY2, [61]),
      runResult(159, 2, 55, 123, "failed", DAY2, [61]), runResult(160, 3, 55, 123, "passed", DAY3),
      runResult(161, 1, 56, 124, "failed", DAY1, [62]), runResult(162, 2, 56, 124, "passed", DAY2),
      runResult(163, 1, 57, 125, "blocked", DAY1, [61]), runResult(164, 2, 57, 125, "passed", DAY2),
    ]
    const bugs = [bug(61, 2, "Resolved", "Resolved", [121, 122, 123, 125]), bug(62, 2, "Closed", "Completed", [124])]
    const rounds = { of: new Map([[1, 1], [2, 2], [3, 2]]), current: 2 }
    const rows = rankBugs(bugs, points, holding, ran, { ran, testLinks: new Map(), rounds })
    expect(rows.map(r => [r.bug.id, r.earlierPassing])).toEqual([[61, 1], [62, 1]])
  })

  it("counts no earlier failures without a round before the current one, or without the latest results", () => {
    const points = [point(51, 121, "passed")]
    const ran = [runResult(151, 1, 51, 121, "failed", DAY1, [61]), runResult(152, 2, 51, 121, "passed", DAY2)]
    const bugs = [bug(61, 2, "Active", "InProgress", [121])]
    expect(rankBugs(bugs, points, holding, ran, { ran, testLinks: new Map() })[0].earlierPassing).toBe(0)
    expect(rankBugs(bugs, points, holding, ran, { ran, testLinks: new Map(), rounds: { of: new Map([[1, 1], [2, 1]]), current: 1 } })[0].earlierPassing).toBe(0)
    expect(rankBugs(bugs, points, holding, ran)[0].earlierPassing).toBe(0)
  })

  it("keeps the case's links as the count when it is not given the latest results, as the Bugs under test are", () => {
    const points = [point(51, 121, "failed")]
    const ran = [runResult(151, 1, 51, 121, "failed", DAY1, [62])]
    expect(heldOf(rankBugs([bug(61, 2, "Active", "InProgress", [121])], points, null, ran))).toEqual({ 61: 1 })
  })
})

describe("the retest queue", () => {
  const bugs = [
    bug(21, 2, "Resolved", "Resolved", [101]),
    bug(22, 3, "Active", "InProgress", [102]),
    bug(23, 2, "resolved", "Resolved", [104]),
    bug(24, 2, "Resolved", "Resolved", [103]),
  ]

  it("holds each failed or blocked point whose case links a Bug in the ready-for-retest state, owned by its tester", () => {
    const queue = retestQueue(POINTS, bugs, "Resolved", [])
    expect(queue.map(r => [r.caseId, r.configuration, r.outcome, r.bugs.map(b => b.id), r.owner?.name])).toEqual([
      [101, "Chrome", "failed", [21], "Tester A"],
      [101, "Edge", "blocked", [21], "Tester A"],
      [104, "Chrome", "blocked", [23], "Tester B"],
    ])
  })

  it("leaves out a passed point, and matches the state with any case and spacing", () => {
    expect(retestQueue(POINTS, bugs, "  RESOLVED ", []).map(r => r.caseId)).toEqual([101, 101, 104])
  })

  it("follows the team's own ready-for-retest state", () => {
    expect(retestQueue(POINTS, [bug(25, 2, "Ready to test", "Resolved", [102])], "Ready to test", []).map(r => r.caseId)).toEqual([102])
    expect(retestQueue(POINTS, bugs, "Ready to test", [])).toEqual([])
  })

  it("holds nothing when the plan names no ready-for-retest state", () => {
    expect(retestQueue(POINTS, [...bugs, bug(26, 2, " ", "Resolved", [101])], "", [])).toEqual([])
  })

  it("says why it stays empty when the plan names no state, or one the project's Bug types do not have", () => {
    const agile = ["New", "Active", "Resolved", "Closed"]
    expect(retestProblem("", ["New", "Approved", "Committed", "Done", "Removed"])).toBe(
      "The project's Bug types have no state in the Resolved category, so the retest queue stays empty until the exit criteria name a Bug state for it.")
    expect(retestProblem("Ready for retest", agile)).toBe(
      "The project's Bug types have no state named Ready for retest, so the retest queue stays empty until the exit criteria name one they have.")
    expect(retestProblem(" resolved ", agile)).toBeNull()
  })

  it("says nothing of a named state when the page could not read the project's Bug states", () => {
    expect(retestProblem("Ready for retest", null)).toBeNull()
    expect(retestProblem("", null)).not.toBeNull()
  })

  // One case on three configurations: two passed, and the third failed with a Bug on its result.
  const one = [point(41, 107, "passed", "Config A"), point(42, 107, "passed", "Config B"), point(43, 107, "failed", "Config C")]
  const found = (outcome: Result["outcome"], pointId: number, bugIds: number[] = []) => result(pointId + 100, pointId, 107, outcome, "2026-12-02T10:00:00Z", "", bugIds)

  it("holds only the point whose result found the Bug, on its configuration", () => {
    const queue = retestQueue(one, [bug(26, 2, "Resolved", "Resolved", [107])], "Resolved", [found("passed", 41), found("passed", 42), found("failed", 43, [26])])
    expect(queue.map(r => [r.caseId, r.configuration, r.outcome, r.bugs.map(b => b.id)])).toEqual([[107, "Config C", "failed", [26]]])
  })

  it("leaves out another failed point of the case whose results are not associated with the Bug", () => {
    const points = [point(41, 107, "failed", "Config A"), point(42, 107, "passed", "Config B"), point(43, 107, "failed", "Config C")]
    const queue = retestQueue(points, [bug(26, 2, "Resolved", "Resolved", [107])], "Resolved", [found("failed", 41), found("passed", 42), found("failed", 43, [26])])
    expect(queue.map(r => r.configuration)).toEqual(["Config C"])
  })

  it("holds the point when any of its results found the Bug, not only its latest", () => {
    const earlier = result(150, 43, 107, "failed", "2026-12-01T10:00:00Z", "", [26])
    const queue = retestQueue(one, [bug(26, 2, "Resolved", "Resolved", [107])], "Resolved", [earlier, found("failed", 43)])
    expect(queue.map(r => r.configuration)).toEqual(["Config C"])
  })

  it("matches a result with no point by its case and configuration", () => {
    const points = [point(44, 108, "failed", "Chrome"), point(45, 108, "failed", "Edge")]
    const queue = retestQueue(points, [bug(27, 2, "Resolved", "Resolved", [108])], "Resolved", [result(160, null, 108, "failed", "2026-12-02T10:00:00Z", "", [27])])
    expect(queue.map(r => r.configuration)).toEqual(["Chrome"])
  })

  it("holds every failed or blocked point of a case the Bug is only linked to, the failed points first", () => {
    const points = [point(41, 107, "failed", "Config A"), point(43, 107, "blocked", "Config C"), point(46, 109, "failed", "Config A")]
    const linked = bug(28, 2, "Resolved", "Resolved", [107, 109])
    const queue = retestQueue(points, [linked], "Resolved", [result(170, 46, 109, "failed", "2026-12-02T10:00:00Z", "", [28])])
    expect(queue.map(r => [r.caseId, r.configuration])).toEqual([[107, "Config A"], [109, "Config A"], [107, "Config C"]])
  })
})

describe("the blocked cases", () => {
  it("waits on the Bugs its latest result links, an open one owned by its assignee and a Closed one by its tester", () => {
    const bugs = [bug(31, 2, "Active", "InProgress", [], "Developer B"), bug(32, 3, "Resolved", "Resolved", []), bug(33, 1, "Closed", "Completed", [])]
    const results = [
      result(6, 2, 101, "blocked", "2026-12-01T10:00:00Z", "", [32]),
      result(7, 2, 101, "blocked", "2026-12-02T10:00:00Z", "", [31, 33]),
    ]
    const first = blockedList(POINTS, bugs, results).find(b => b.caseId === 101)!
    expect(first.configuration).toBe("Edge")
    expect(first.waitsOn).toEqual([
      { kind: "bug", bug: bugs[0], owner: { name: "Developer B" } },
      { kind: "bug", bug: bugs[2], owner: { name: "Tester A" } },
    ])
  })

  it("never waits on its case's links or an earlier result's Bugs, which hold earlier rounds", () => {
    const linked = bug(34, 2, "Active", "InProgress", [101])
    const results = [
      result(6, 2, 101, "blocked", "2026-12-01T10:00:00Z", "", [34]),
      result(7, 2, 101, "blocked", "2026-12-02T10:00:00Z", "Login page will not load. Tried it twice."),
    ]
    const row = blockedList(POINTS, [linked], results).find(b => b.caseId === 101)!
    expect(row.waitsOn).toEqual([{ kind: "note", text: "Login page will not load.", owner: { name: "Tester A" } }])
  })

  it("does not take another point's Bug", () => {
    const found = bug(34, 2, "Active", "InProgress", [101])
    const results = [
      result(6, 1, 101, "failed", "2026-12-03T10:00:00Z", "", [34]),
      result(7, 2, 101, "blocked", "2026-12-02T10:00:00Z", "Login page will not load"),
    ]
    const row = blockedList(POINTS, [found], results).find(b => b.caseId === 101)!
    expect(row.waitsOn).toEqual([{ kind: "note", text: "Login page will not load", owner: { name: "Tester A" } }])
  })

  it("with no Bug linked, waits on the first sentence of the latest result's comment, owned by the tester", () => {
    const results = [
      result(1, 5, 104, "blocked", "2026-12-01T10:00:00Z", "Waiting for a test account"),
      result(2, 5, 104, "blocked", "2026-12-02T10:00:00Z", "  Waiting for the payment sandbox! The vendor said Monday."),
      result(3, 5, 104, "blocked", "2026-11-30T10:00:00Z", "Older note"),
    ]
    const row = blockedList(POINTS, [], results).find(b => b.caseId === 104)!
    expect(row.waitsOn).toEqual([{ kind: "note", text: "Waiting for the payment sandbox!", owner: { name: "Tester B" } }])
  })

  it("ends the first sentence at the end of its line", () => {
    const row = blockedList(POINTS, [], [result(1, 5, 104, "blocked", "2026-12-02T10:00:00Z", "Needs a test account\r\nAsked for one on Monday")]).find(b => b.caseId === 104)!
    expect(row.waitsOn).toEqual([{ kind: "note", text: "Needs a test account", owner: { name: "Tester B" } }])
  })

  it("takes a linked work item that is not a Bug the page holds as no Bug", () => {
    const row = blockedList(POINTS, [], [result(1, 5, 104, "blocked", "2026-12-02T10:00:00Z", "Needs data", [99])]).find(b => b.caseId === 104)!
    expect(row.waitsOn).toEqual([{ kind: "note", text: "Needs data", owner: { name: "Tester B" } }])
  })

  it("matches a result with no point by its case and configuration", () => {
    const row = blockedList(POINTS, [], [result(4, null, 105, "blocked", "2026-12-02T10:00:00Z", "Needs data")]).find(b => b.caseId === 105)!
    expect(row.waitsOn).toEqual([{ kind: "note", text: "Needs data", owner: { name: "Tester A" } }])
  })

  it("says nothing is known when the latest result links no Bug and has no comment, and the tester owns finding out", () => {
    const row = blockedList(POINTS, [bug(36, 2, "Active", "InProgress", [105])], [result(5, 6, 105, "blocked", "2026-12-02T10:00:00Z", "   ")]).find(b => b.caseId === 105)!
    expect(row.waitsOn).toEqual([{ kind: "unknown", owner: { name: "Tester A" } }])
    expect(blockedList(POINTS, [bug(36, 2, "Active", "InProgress", [105])], []).find(b => b.caseId === 105)!.waitsOn).toEqual([{ kind: "unknown", owner: { name: "Tester A" } }])
  })

  it("lists only blocked points, in the plan's order", () => {
    expect(blockedList(POINTS, [], []).map(b => [b.caseId, b.configuration])).toEqual([[101, "Edge"], [104, "Chrome"], [105, "Chrome"]])
  })
})

describe("Bugs under test that a failing case tests", () => {
  // Case 101 and case 102 each have a failed point, case 103 passed and case 104 is blocked.
  const holding = { maxSeverity: 2, noSeverity: true }

  it("names each open Bug at a criterion's level that a case with a failed point tests, in the order of the Bugs it is given", () => {
    const underTest = [bug(212, 1, "Active", "InProgress", [102]), bug(211, null, "New", "Proposed", [101]), bug(210, 2, "Resolved", "Resolved", [104, 101])]
    const links = new Map([[210, [104, 101]], [211, [101]], [212, [102]]])
    expect(linkedToFailing(underTest, POINTS, links, holding).map(b => b.id)).toEqual([212, 211, 210])
  })

  it("leaves out a Bug that is Closed, below the level, only related to a case, or tested only by cases that do not fail", () => {
    const underTest = [
      bug(213, 1, "Closed", "Completed", [101]),
      bug(214, 3, "Active", "InProgress", [101]),
      bug(215, 1, "Active", "InProgress", [101]),
      bug(216, 1, "Active", "InProgress", [103, 104]),
    ]
    const links = new Map([[213, [101]], [214, [101]], [216, [103, 104]]])
    expect(linkedToFailing(underTest, POINTS, links, holding)).toEqual([])
  })

  it("warns of nothing without a Bug criterion, and of a Bug with no severity only when the criterion holds one", () => {
    const underTest = [bug(217, null, "New", "Proposed", [101]), bug(218, 1, "Active", "InProgress", [101])]
    const links = new Map([[217, [101]], [218, [101]]])
    expect(linkedToFailing(underTest, POINTS, links, null)).toEqual([])
    expect(linkedToFailing(underTest, POINTS, links, { maxSeverity: 2, noSeverity: false }).map(b => b.id)).toEqual([218])
  })
})

// Decision 68: every list puts what needs action first. Bugs go open, then ready for retest, then
// Closed, each by priority with none last, then by the cases they hold, then by id. Cases and points go
// failed, blocked, not run, passed, then not applicable, each in the plan's order.
describe("the order of what needs action", () => {
  // Case 101 and case 102 fail, cases 104 and 105 are blocked, case 103 passed and case 106 has not run.
  const bugs = [
    ranked(bug(21, 1, "Active", "InProgress", [101, 102]), 2),
    ranked(bug(22, 4, "Active", "InProgress", [103]), 1),
    ranked(bug(23, 2, "Resolved", "Resolved", [101, 102, 104]), 1),
    ranked(bug(24, 1, "Closed", "Completed", [101]), 1),
    ranked(bug(25, 1, "New", "Proposed", [101, 104, 105]), null),
    ranked(bug(26, 2, "Active", "InProgress", [102, 105]), 2),
  ]

  it("ranks open Bugs, then those ready for retest, then Closed ones, each by priority, then cases held, then id", () => {
    expect(rankBugs(bugs, POINTS, null, [], undefined, "Resolved").map(r => r.bug.id)).toEqual([22, 21, 26, 25, 23, 24])
  })

  it("ranks a Bug in the ready-for-retest state as open when the plan names no such state", () => {
    expect(rankBugs(bugs, POINTS, null).map(r => r.bug.id)).toEqual([23, 22, 21, 26, 25, 24])
  })

  it("matches the ready-for-retest state with any case and spacing, and ranks a Closed Bug in it as Closed", () => {
    const done = [ranked(bug(27, 2, "Done", "Completed", [101]), 1), ranked(bug(28, 2, "done", "Resolved", [103]), 2), ranked(bug(29, 2, "Active", "InProgress", [103]), 3)]
    expect(rankBugs(done, POINTS, null, [], undefined, " Done ").map(r => r.bug.id)).toEqual([29, 28, 27])
  })

  it("lists a Bug's cases failed, blocked, not run, passed, then not applicable, each in the plan's order, with a case outside the plan last", () => {
    const points = [...POINTS, point(8, 107, "notApplicable")]
    const row = rankBugs([bug(30, 2, "Active", "InProgress", [103, 104, 106, 107, 102, 101, 999])], points, null)[0]
    expect(row.cases.map(c => c.caseId)).toEqual([101, 102, 104, 106, 103, 107, 999])
  })

  it("lists the work items outside the Bug category with the most cases first, then by id", () => {
    const other = (id: number, caseIds: number[]): OtherItem => ({ id, type: "Defect", title: `Defect ${id}`, state: "Open", assignedTo: null, caseIds })
    const rows = otherRows([other(31, [101]), other(32, [102, 101]), other(33, [104, 102]), other(34, [103, 104, 105])], POINTS, [])
    expect(rows.map(r => r.item.id)).toEqual([34, 32, 33, 31])
    expect(rows[1].cases.map(c => c.caseId)).toEqual([101, 102])
  })

  it("puts the failed points of the retest queue before the blocked ones, each in the plan's order", () => {
    const queue = retestQueue(POINTS, [bug(35, 2, "Resolved", "Resolved", [101, 102])], "Resolved", [])
    expect(queue.map(r => [r.caseId, r.configuration, r.outcome])).toEqual([[101, "Chrome", "failed"], [102, "Chrome", "failed"], [101, "Edge", "blocked"]])
  })

  it("lists the Bugs a blocked point waits on in the order of the Bugs it is given, not the order its result links them", () => {
    const given = [bug(37, 2, "Active", "InProgress", []), bug(36, 2, "Active", "InProgress", [])]
    const results = [result(8, 5, 104, "blocked", "2026-12-02T10:00:00Z", "", [36, 37])]
    const row = blockedList(POINTS, given, results).find(b => b.caseId === 104)!
    expect(row.waitsOn.map(w => (w.kind === "bug" ? w.bug.id : w.kind))).toEqual([37, 36])
  })
})

describe("the gap on each Bug", () => {
  const holding = { maxSeverity: 2, noSeverity: true }
  const DAY1 = "2026-12-01T10:00:00Z"
  const DAY2 = "2026-12-08T10:00:00Z"
  const DAY3 = "2026-12-09T10:00:00Z"
  // A result with a comment, in a run of its own.
  const said = (id: number, runId: number, pointId: number, caseId: number, outcome: Result["outcome"], completed: string, comment: string, bugIds: number[]): Result => ({
    ...result(id, pointId, caseId, outcome, completed, comment, bugIds), runId,
  })

  it("lists the cases its count holds, worst first and then in the plan's order, each with the configurations and worst outcome of its points held", () => {
    const points = [point(51, 122, "blocked"), point(52, 121, "failed"), point(53, 121, "blocked", "Edge"), point(54, 123, "passed")]
    const ran = [
      runResult(151, 1, 51, 122, "blocked", DAY1, [61]),
      runResult(152, 1, 52, 121, "failed", DAY1, [61]),
      runResult(153, 1, 53, 121, "blocked", DAY1, [61]),
      runResult(154, 1, 54, 123, "passed", DAY1, [61]),
    ]
    const [row] = rankBugs([bug(61, 2, "Active", "InProgress", [121, 122, 123])], points, holding, ran, { ran, testLinks: new Map() })
    expect(row.heldCases).toEqual([
      { caseId: 121, title: "Case 121", outcome: "failed", configurations: ["Chrome", "Edge"] },
      { caseId: 122, title: "Case 122", outcome: "blocked", configurations: ["Chrome"] },
    ])
    expect(row.heldCases).toHaveLength(row.held)
  })

  it("lists no case held for a Closed Bug and says nothing of what it does today, as its count holds none", () => {
    const points = [point(51, 121, "failed")]
    const ran = [said(151, 1, 51, 121, "failed", DAY1, "The card is declined.", [64])]
    const [row] = rankBugs([bug(64, 1, "Closed", "Completed", [121])], points, holding, ran, { ran, testLinks: new Map() })
    expect([row.held, row.heldCases, row.today]).toEqual([0, [], null])
  })

  it("lists the linked cases failed or blocked for a Bug under test, as its count does", () => {
    const [row] = rankBugs([bug(11, 3, "Active", "InProgress", [101, 103])], POINTS, null)
    expect(row.heldCases).toEqual([{ caseId: 101, title: "Case 101", outcome: "failed", configurations: ["Chrome", "Edge"] }])
    expect(row.heldCases).toHaveLength(row.held)
  })

  it("lists the cases it failed in an earlier round that pass now, as that count does", () => {
    const points = [
      point(51, 121, "passed"), point(52, 121, "passed", "Edge"),
      point(53, 122, "passed"), point(54, 122, "failed", "Edge"),
      point(55, 124, "passed"),
    ]
    const ran = [
      runResult(151, 1, 51, 121, "failed", DAY1, [61]), runResult(152, 2, 51, 121, "passed", DAY2),
      runResult(153, 1, 52, 121, "failed", DAY1, [61]), runResult(154, 2, 52, 121, "passed", DAY2),
      runResult(155, 1, 53, 122, "failed", DAY1, [61]), runResult(156, 2, 53, 122, "passed", DAY2),
      runResult(157, 1, 54, 122, "failed", DAY1, [61]), runResult(158, 2, 54, 122, "failed", DAY2, [61]),
      runResult(161, 1, 55, 124, "failed", DAY1, [62]), runResult(162, 2, 55, 124, "passed", DAY2),
    ]
    const bugs = [bug(61, 2, "Resolved", "Resolved", [121, 122]), bug(62, 2, "Closed", "Completed", [124])]
    const rounds = { of: new Map([[1, 1], [2, 2]]), current: 2 }
    const rows = rankBugs(bugs, points, holding, ran, { ran, testLinks: new Map(), rounds })
    expect(rows.map(r => [r.bug.id, r.passingNow])).toEqual([
      [61, [{ caseId: 121, title: "Case 121", outcome: "passed", configurations: ["Chrome", "Edge"] }]],
      [62, [{ caseId: 124, title: "Case 124", outcome: "passed", configurations: ["Chrome"] }]],
    ])
    expect(rows.map(r => r.passingNow.length)).toEqual(rows.map(r => r.earlierPassing))
    expect(rankBugs(bugs, points, holding, ran, { ran, testLinks: new Map() }).map(r => r.passingNow)).toEqual([[], []])
  })

  it("says what a Bug does today from the comment of the newest failed result that links it and has one, word for word", () => {
    const points = [point(51, 121, "failed"), point(52, 122, "failed", "Edge"), point(53, 123, "blocked")]
    const ran = [
      said(171, 1, 51, 121, "failed", DAY1, "The card is declined.", [61]),
      said(172, 2, 52, 122, "failed", DAY2, "  The card form clears itself.\nThen it shows no message.  ", [61]),
      said(173, 3, 51, 121, "failed", DAY3, " ", [61]),
      said(174, 3, 53, 123, "blocked", DAY3, "Cannot reach the card form.", [61]),
      said(175, 3, 51, 121, "failed", DAY3, "Another Bug's words.", [62]),
    ]
    const [row] = rankBugs([bug(61, 2, "Active", "InProgress", [121, 122, 123])], points, holding, ran, { ran, testLinks: new Map() })
    expect(row.today).toEqual({ comment: "The card form clears itself.\nThen it shows no message.", caseId: 122, title: "Case 122", configuration: "Edge", completed: DAY2 })
  })

  // Azure DevOps names a result's configuration by its id alone, so a live result has no name for it.
  it("names the configuration of the point a result ran, since a live result names none", () => {
    const points = [point(51, 121, "failed", "Edge")]
    const ran = [{ ...said(151, 1, 51, 121, "failed", DAY1, "The card is declined.", [61]), configuration: "" }]
    const [row] = rankBugs([bug(61, 2, "Active", "InProgress", [121])], points, holding, ran, { ran, testLinks: new Map() })
    expect(row.today?.configuration).toBe("Edge")
  })

  it("says nothing of what a Bug does today when no failed result that links it has a comment, and reads no roll-up run when given the runs to weigh", () => {
    const points = [point(51, 121, "failed")]
    const ran = [said(171, 1, 51, 121, "failed", DAY1, "", [61]), said(172, 2, 51, 121, "blocked", DAY2, "Blocked by it.", [61])]
    const rollUp = said(173, 9, 51, 121, "failed", DAY3, "Copied into the roll-up run.", [61])
    const [row] = rankBugs([bug(61, 2, "Active", "InProgress", [121])], points, holding, [...ran, rollUp], { ran, testLinks: new Map() })
    expect(row.today).toBeNull()
    expect(rankBugs([bug(61, 2, "Active", "InProgress", [121])], points, null, [rollUp])[0].today?.comment).toBe("Copied into the roll-up run.")
  })
})

describe("the Bugs by state", () => {
  const BUGS = [
    bug(71, 2, "Closed", "Completed", []),
    bug(72, 1, "Active", "InProgress", []),
    bug(73, null, "New", "Proposed", []),
    bug(74, 3, "Testing", "InProgress", []),
    bug(75, 3, "Active", "InProgress", []),
    bug(76, 4, "Removed", "Removed", []),
    bug(77, 2, "Resolved", "Resolved", []),
    bug(78, 2, "Committed", "InProgress", []),
  ]
  const states = (rows: ReturnType<typeof bugsByState>) => rows.map(r => r.state)

  it("goes in the order of the workflow: new, in progress, resolved, Closed, then removed, and by name within each", () => {
    expect(states(bugsByState(BUGS))).toEqual(["New", "Active", "Committed", "Testing", "Resolved", "Closed", "Removed"])
  })

  it("takes the project's order of its Bug states within each step, and puts a state the project lacks after those it has", () => {
    const project = ["New", "Testing", "Active", "Resolved", "Closed", "Removed"]
    expect(states(bugsByState(BUGS, project))).toEqual(["New", "Testing", "Active", "Committed", "Resolved", "Closed", "Removed"])
  })

  it("counts each state's Bugs by severity, none apart, and in all", () => {
    const active = bugsByState(BUGS).find(r => r.state === "Active")!
    expect([...active.bySeverity]).toEqual([[1, 1], [3, 1]])
    expect(active.total).toBe(2)
    const added = bugsByState(BUGS).find(r => r.state === "New")!
    expect([...added.bySeverity]).toEqual([[null, 1]])
    expect(bugsByState(BUGS).reduce((n, r) => n + r.total, 0)).toBe(BUGS.length)
  })

  it("has no state when there is no Bug", () => {
    expect(bugsByState([])).toEqual([])
  })
})
