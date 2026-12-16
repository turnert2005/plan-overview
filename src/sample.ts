// An invented plan with every section filled, for the local preview and the drawing tests. Every
// name, case, Bug, build and person here is made up; none comes from a real organization.

import type { Bug, LinkedItem, Outcome, PlanInfo, Point, Result, Suite } from "./model"
import type { PlanFacts } from "./overview"
import type { TrendDay } from "./trend"

export const SAMPLE_TODAY = "2026-12-03"
export const SAMPLE_SINCE = "2026-12-02T15:00:00.000Z"

const PLAN: PlanInfo = {
  id: 41,
  name: "Checkout release",
  description:
    "<p>Shoppers can pay by card, by gift card and by saved card before the holiday release.</p>" +
    "<h2>In scope</h2><ul><li>Card, gift card and saved card payment</li><li>Sign in and password reset</li></ul>" +
    '<p>Test data: <a href="https://example.test/test-cards">the shared test cards</a>.</p>',
  startDate: "2026-11-23",
  endDate: "2026-12-11",
  iteration: "Store\\Release 4",
  owner: { name: "Tester A" },
  active: true,
}

const SUITES: Suite[] = [
  { id: 1, name: "Checkout release", parentId: null, requirementId: null },
  { id: 2, name: "Sign in", parentId: 1, requirementId: 7 },
  { id: 3, name: "Payment", parentId: 1, requirementId: null },
  { id: 4, name: "Saved cards", parentId: 3, requirementId: null },
]

const CASES: Record<number, string> = {
  101: "Sign in with email",
  102: "Reset a password",
  103: "Pay by card",
  104: "Apply a gift card",
  105: "Pay in two parts",
  106: "Print a receipt",
  107: "Save a card",
  108: "Remove a saved card",
  109: "Pay by saved card",
  110: "Expired saved card",
  111: "Pay with a voucher",
}

const point = (id: number, suiteId: number, caseId: number, configuration: string, tester: string, outcome: Outcome): Point => ({
  id, suiteId, caseId, caseTitle: CASES[caseId], configuration, tester: { name: tester }, outcome,
})

const POINTS: Point[] = [
  point(1, 2, 101, "Chrome", "Tester A", "passed"),
  point(2, 2, 101, "Edge", "Tester A", "passed"),
  point(3, 2, 102, "Chrome", "Tester B", "failed"),
  point(4, 2, 102, "Edge", "Tester B", "passed"),
  point(5, 3, 103, "Chrome", "Tester A", "failed"),
  point(6, 3, 103, "Edge", "Tester A", "blocked"),
  point(7, 3, 104, "Chrome", "Tester B", "blocked"),
  point(8, 3, 105, "Chrome", "Tester A", "notRun"),
  point(9, 3, 106, "Chrome", "Tester B", "notApplicable"),
  point(14, 3, 111, "Chrome", "Tester A", "blocked"),
  point(10, 4, 107, "Chrome", "Tester A", "passed"),
  point(11, 4, 108, "Chrome", "Tester B", "passed"),
  point(12, 4, 109, "Chrome", "Tester A", "failed"),
  point(13, 4, 110, "Chrome", "Tester B", "passed"),
]

const BUILDS: Record<number, { id: number; number: string }> = {
  1: { id: 501, number: "4.2.1" },
  2: { id: 502, number: "4.2.2" },
  3: { id: 503, number: "4.2.3" },
}

// Each run's name, which puts runs 1 and 2 in round 1 and run 3 in round 2.
const RUN_NAMES: Record<number, string> = {
  1: "UAT round 1",
  2: "UAT round 1, second pass",
  3: "UAT round 2",
}

let nextResult = 1
const run = (runId: number, completed: string, entries: [pointId: number, outcome: Outcome, comment?: string, bugIds?: number[]][]): Result[] =>
  entries.map(([pointId, outcome, comment = "", bugIds = []]) => {
    const p = POINTS.find(x => x.id === pointId)!
    return { id: nextResult++, runId, runName: RUN_NAMES[runId], pointId, caseId: p.caseId, outcome, completed, configuration: p.configuration, build: BUILDS[runId], comment, bugIds, ...(p.tester ? { runBy: p.tester } : {}) }
  })

const RESULTS: Result[] = [
  ...run(1, "2026-11-25T16:00:00.000Z", [[1, "passed"], [3, "passed"], [5, "failed", "", [201]], [10, "passed"], [12, "passed"]]),
  ...run(2, "2026-12-01T16:00:00.000Z", [
    [2, "passed"], [4, "passed"], [5, "failed", "", [201]], [6, "blocked"], [11, "passed"],
    [12, "failed", "The bank accepts the saved card, and checkout still says it was declined.", [201]],
    [13, "failed", "", [204]],
  ]),
  ...run(3, "2026-12-03T14:00:00.000Z", [
    [3, "failed", "Failed, the verdict of the automated check. Pending my review.", [202]],
    [7, "blocked", "", [203]],
    [13, "passed", "The total matched the cart. This outcome is the verdict of the automated check, pending my review."],
    [14, "blocked", "Waiting for a test voucher from the payments team"],
    [1, "passed", "Passed, the verdict of the automated check, pending my review."],
    [10, "passed", "", [205]],
  ]),
]

const bug = (id: number, title: string, severity: number | null, priority: number | null, state: string, stateCategory: Bug["stateCategory"], assignee: string | null, targetDate: string | null, caseIds: number[], under: number | null = null): Bug => ({
  id, title, severity, priority, state, stateCategory, assignedTo: assignee ? { name: assignee } : null, targetDate, caseIds, under,
})

// When Bug 201 counts as fixed, as its Acceptance Criteria say it.
const ACCEPTANCE = "<p>A valid card is accepted on the first try.</p><ul><li>A saved card pays without its number typed again.</li><li>A declined card says why.</li></ul>"

const BUGS: Bug[] = [
  { ...bug(201, "Card payment declined for a valid card", 2, 1, "Resolved", "Resolved", "Developer A", "2026-12-08", [103, 109]), acceptanceCriteria: ACCEPTANCE },
  bug(202, "Password reset email never arrives", 3, 2, "Active", "InProgress", "Developer B", null, [102]),
  bug(203, "Gift card service times out", 1, 1, "Active", "InProgress", "Developer B", "2026-12-05", [104]),
  bug(204, "Expired card shows no message", 2, 2, "Closed", "Completed", "Developer A", null, [110]),
  bug(205, "Saved card list flickers", null, null, "New", "Proposed", null, null, [107]),
  // Filed under a story linked to the plan, and named by no case or result.
  bug(208, "Saved card charged twice on retry", 2, 2, "New", "Proposed", "Developer B", null, [], 303),
]

// The Bugs the cases test rather than found: a fix delivered as a Bug, and a defect found in use.
const UNDER_TEST: Bug[] = [
  bug(206, "Gift card balance rounds down", 2, 2, "Resolved", "Resolved", "Developer A", "2026-12-04", [104]),
  bug(207, "Receipt total leaves out the voucher", 3, 3, "Active", "InProgress", "Developer B", null, [106, 111]),
]

const BEFORE = new Map<number, string>([[201, "Active"], [202, "Active"], [203, "New"], [204, "Closed"], [208, "New"]])

// Passed, failed, blocked and not run by day; one point does not apply throughout.
const TREND: TrendDay[] = ([
  ["2026-11-23", 0, 0, 0], ["2026-11-24", 0, 0, 0], ["2026-11-25", 2, 1, 0], ["2026-11-26", 3, 1, 0],
  ["2026-11-27", 3, 1, 1], ["2026-11-30", 4, 1, 1], ["2026-12-01", 4, 2, 2], ["2026-12-02", 5, 2, 2], ["2026-12-03", 6, 3, 3],
] as const).map(([date, passed, failed, blocked]) => ({
  date, counts: { passed, failed, blocked, notRun: 13 - passed - failed - blocked, notApplicable: 1, total: 14 },
}))

const TASKS: LinkedItem[] = [
  { id: 301, type: "Task", title: "Load test data for gift cards", state: "Active", assignedTo: { name: "Developer B" } },
  { id: 302, type: "Task", title: "Set up the Edge test machine", state: "Closed", assignedTo: { name: "Tester B" } },
  { id: 303, type: "User Story", title: "Pay with a saved card", state: "Active", assignedTo: { name: "Developer B" } },
]

export function samplePlan(): PlanFacts {
  return {
    plan: PLAN,
    suites: SUITES,
    points: POINTS,
    results: RESULTS,
    bugs: BUGS,
    underTest: UNDER_TEST,
    bugStatesBefore: BEFORE,
    trend: TREND,
    tasks: TASKS,
    notRunReasons: new Map([[105, "Waiting on test data"]]),
    signoffs: [{
      name: "Reviewer A", role: "Product owner", at: "2026-12-02T17:00:00.000Z", verdict: "noGo", decision: "noGo", criteria: { unmet: 5, of: 5 },
      counts: { passed: 5, failed: 2, blocked: 2, notRun: 4, notApplicable: 1, total: 14 }, passPercent: 38,
      review: { waiting: 2, of: 9, passed: 1, failed: 1, blocked: 0 }, note: "Waiting on the card payment fix.",
    }],
  }
}
