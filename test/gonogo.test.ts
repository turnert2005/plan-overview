// The go/no-go (src/gonogo.ts): which Bugs do not meet the exit criteria, each exit criterion met or not, the
// verdict, and the reading of a team's saved settings. Every Bug here is invented.

import { describe, expect, it } from "vitest"

import {
  DEFAULT_SETTINGS, defaultsFor, goNoGo as decide, holdingRule, holdsGoLive, isClosed, readPlanSettings, severityOf,
  type Criterion, type PlanSettings,
} from "../src/gonogo"
import type { Bug, Counts } from "../src/model"
import type { Waiting } from "../src/review"

const bug = (id: number, severity: number | null, state: string, stateCategory: Bug["stateCategory"]): Bug => ({
  id, title: `Bug ${id}`, state, stateCategory, severity, assignedTo: { name: "Developer A" }, targetDate: null, caseIds: [], under: null,
})

const counts = (c: Partial<Counts>): Counts => {
  const full = { passed: 0, failed: 0, blocked: 0, notRun: 0, notApplicable: 0, ...c }
  return { ...full, total: full.passed + full.failed + full.blocked + full.notRun + full.notApplicable }
}

const settings = (criteria: Criterion[]): PlanSettings => ({ ...DEFAULT_SETTINGS, criteria })

// The outcomes waiting for review, all of them passed ones, out of every point with an outcome.
const review = (c: Counts, waiting = 0): Waiting => ({ waiting, of: c.passed + c.failed + c.blocked, passed: waiting, failed: 0, blocked: 0 })

const goNoGo = (s: PlanSettings, c: Counts, bugs: readonly Bug[], waiting = 0) => decide(s, c, bugs, review(c, waiting))

describe("a Bug's severity", () => {
  it("is the number at the start of the Severity value", () => {
    expect(severityOf("1 - Critical")).toBe(1)
    expect(severityOf("2 - High")).toBe(2)
    expect(severityOf(" 3 - Medium")).toBe(3)
    expect(severityOf("4")).toBe(4)
  })

  it("is unknown when the value does not start with a number", () => {
    expect(severityOf("High")).toBeNull()
    expect(severityOf("")).toBeNull()
    expect(severityOf(undefined)).toBeNull()
    expect(severityOf(2)).toBeNull()
  })
})

describe("when a Bug is Closed", () => {
  it("is Closed in the Completed or Removed category, and open in every other", () => {
    expect(isClosed(bug(1, 2, "Closed", "Completed"))).toBe(true)
    expect(isClosed(bug(1, 2, "Removed", "Removed"))).toBe(true)
    expect(isClosed(bug(1, 2, "Resolved", "Resolved"))).toBe(false)
    expect(isClosed(bug(1, 2, "Active", "InProgress"))).toBe(false)
    expect(isClosed(bug(1, 2, "New", "Proposed"))).toBe(false)
  })
})

describe("a Bug that does not meet the exit criteria", () => {
  const level = (maxSeverity: number, noSeverity = true) => ({ maxSeverity, noSeverity })

  it("holds when its severity is at or above the level and it is not Closed", () => {
    expect(holdsGoLive(bug(1, 1, "Active", "InProgress"), level(2))).toBe(true)
    expect(holdsGoLive(bug(1, 2, "New", "Proposed"), level(2))).toBe(true)
  })

  it("still holds when Resolved, until it is Closed", () => {
    expect(holdsGoLive(bug(1, 2, "Resolved", "Resolved"), level(2))).toBe(true)
    expect(holdsGoLive(bug(1, 2, "Closed", "Completed"), level(2))).toBe(false)
  })

  it("holds with no severity at any level, until it is Closed, when the criterion says so", () => {
    expect(holdsGoLive(bug(1, null, "Active", "InProgress"), level(2))).toBe(true)
    expect(holdsGoLive(bug(1, null, "To Do", "Proposed"), level(1))).toBe(true)
    expect(holdsGoLive(bug(1, null, "Resolved", "Resolved"), level(4))).toBe(true)
    expect(holdsGoLive(bug(1, null, "Done", "Completed"), level(2))).toBe(false)
  })

  it("does not hold with no severity under a criterion saved before 2.0, which counts only rated Bugs", () => {
    expect(holdsGoLive(bug(1, null, "Active", "InProgress"), level(2, false))).toBe(false)
    expect(holdsGoLive(bug(1, 2, "Active", "InProgress"), level(2, false))).toBe(true)
  })

  it("does not hold below the level, or with no Bug criterion", () => {
    expect(holdsGoLive(bug(1, 3, "Active", "InProgress"), level(2))).toBe(false)
    expect(holdsGoLive(bug(1, 1, "Active", "InProgress"), null)).toBe(false)
    expect(holdsGoLive(bug(1, null, "Active", "InProgress"), null)).toBe(false)
  })

  it("takes its level from the widest Bug criterion of the plan, and holds a Bug with no severity when any of them does", () => {
    expect(holdingRule(DEFAULT_SETTINGS)).toEqual(level(2))
    expect(holdingRule(settings([{ kind: "openBugs", maxSeverity: 1, noSeverityHolds: true }, { kind: "openBugs", maxSeverity: 3 }]))).toEqual(level(3))
    expect(holdingRule(settings([{ kind: "openBugs", maxSeverity: 3 }]))).toEqual(level(3, false))
    expect(holdingRule(settings([{ kind: "failed", atMost: 0 }]))).toBeNull()
  })
})

describe("the go/no-go", () => {
  const open = [bug(1, 2, "Resolved", "Resolved"), bug(2, 3, "Active", "InProgress"), bug(3, 1, "Closed", "Completed")]

  it("is No go under the default when a High Bug is only Resolved", () => {
    const result = goNoGo(DEFAULT_SETTINGS, counts({ passed: 10 }), open)
    expect(result.verdict).toBe("noGo")
    expect(result.criteria).toEqual([
      { criterion: { kind: "openBugs", maxSeverity: 2, noSeverityHolds: true }, met: false, rule: "Every Bug of severity 1 to 2, or with no severity, is Closed.", actual: "1 Bug does not meet the exit criteria." },
      { criterion: { kind: "notRun", atMost: 0 }, met: true, rule: "Every point has run.", actual: "All 10 points have run." },
      { criterion: { kind: "failed", atMost: 0 }, met: true, rule: "No point fails.", actual: "None of the 10 points fails." },
      { criterion: { kind: "blocked", atMost: 0 }, met: true, rule: "No point is blocked.", actual: "None of the 10 points is blocked." },
      { criterion: { kind: "waiting", atMost: 0 }, met: true, rule: "No outcome waits for review.", actual: "None of the 10 outcomes waits for review." },
    ])
  })

  it("gives no verdict and judges no criterion when the page cannot read the criteria, however the plan stands", () => {
    const why = "The criteria cannot be read."
    const result = decide(DEFAULT_SETTINGS, counts({ passed: 10 }), [], review(counts({ passed: 10 })), why)
    expect(result).toEqual({ verdict: "noGo", criteria: [], untested: null, withheld: why })
    expect(goNoGo(DEFAULT_SETTINGS, counts({ passed: 10 }), []).withheld).toBeUndefined()
  })

  it("is No go under the default on a plan that has not run, even with no Bug", () => {
    const result = goNoGo(DEFAULT_SETTINGS, counts({ notRun: 10 }), [])
    expect(result.verdict).toBe("noGo")
    expect(result.criteria.map(c => c.met)).toEqual([true, false, true, true, true])
    expect(result.criteria[1].actual).toBe("10 points are not run.")
    expect(result.criteria[4].actual).toBe("No point has an outcome to review.")
  })

  it("is No go under the default when every point failed or was blocked, even with no Bug", () => {
    const result = goNoGo(DEFAULT_SETTINGS, counts({ failed: 2, blocked: 1 }), [])
    expect(result.verdict).toBe("noGo")
    expect(result.criteria.map(c => [c.rule, c.actual, c.met])).toEqual([
      ["Every Bug of severity 1 to 2, or with no severity, is Closed.", "No Bug fails the exit criteria.", true],
      ["Every point has run.", "All 3 points have run.", true],
      ["No point fails.", "2 points fail.", false],
      ["No point is blocked.", "1 point is blocked.", false],
      ["No outcome waits for review.", "None of the 3 outcomes waits for review.", true],
    ])
  })

  it("is No go under the default when an open Bug has no severity, as an Issue of a Basic project has none", () => {
    const issue = bug(68, null, "To Do", "Proposed")
    const result = goNoGo(DEFAULT_SETTINGS, counts({ passed: 3 }), [issue])
    expect(result.verdict).toBe("noGo")
    expect(result.criteria[0]).toMatchObject({ met: false, actual: "1 Bug does not meet the exit criteria." })
    expect(goNoGo(DEFAULT_SETTINGS, counts({ passed: 3 }), [bug(68, null, "Done", "Completed")]).verdict).toBe("go")
  })

  it("is No go under the default when outcomes wait for review, even when every point passed", () => {
    const result = goNoGo(DEFAULT_SETTINGS, counts({ passed: 11 }), [], 11)
    expect(result.verdict).toBe("noGo")
    expect(result.criteria.find(c => c.criterion.kind === "waiting")).toEqual({
      criterion: { kind: "waiting", atMost: 0 }, met: false, rule: "No outcome waits for review.", actual: "11 outcomes wait for review.",
    })
    expect(goNoGo(DEFAULT_SETTINGS, counts({ passed: 11 }), []).verdict).toBe("go")
  })

  it("words a limit on outcomes waiting for review as the band counts them", () => {
    const words = (c: Partial<Counts>, waiting: number, atMost: number) => goNoGo(settings([{ kind: "waiting", atMost }]), counts(c), [], waiting).criteria[0]
    expect(words({ passed: 5 }, 2, 2)).toMatchObject({ met: true, rule: "At most 2 outcomes wait for review.", actual: "2 outcomes wait for review." })
    expect(words({ passed: 5 }, 2, 1)).toMatchObject({ met: false, rule: "At most 1 outcome waits for review.", actual: "2 outcomes wait for review." })
    expect(words({ passed: 5 }, 1, 0)).toMatchObject({ met: false, rule: "No outcome waits for review.", actual: "1 outcome waits for review." })
    expect(words({ passed: 9, failed: 1 }, 0, 0)).toMatchObject({ met: true, actual: "None of the 10 outcomes waits for review." })
    expect(words({ passed: 1 }, 0, 0)).toMatchObject({ met: true, actual: "The one outcome does not wait for review." })
    expect(words({ notRun: 4 }, 0, 0)).toMatchObject({ met: true, actual: "No point has an outcome to review." })
  })

  it("keeps a plan's saved criteria, so outcomes waiting for review hold it only when one of them says so", () => {
    const saved = settings([{ kind: "openBugs", maxSeverity: 2 }, { kind: "notRun", atMost: 0 }])
    expect(goNoGo(saved, counts({ passed: 11 }), [], 11).verdict).toBe("go")
  })

  it("is Go when every criterion is met", () => {
    const result = goNoGo(DEFAULT_SETTINGS, counts({ passed: 10 }), [bug(2, 3, "Active", "InProgress")])
    expect(result.verdict).toBe("go")
    expect(result.criteria[0]).toMatchObject({ met: true, actual: "No Bug fails the exit criteria." })
  })

  it("states each kind of criterion and what the plan shows against it", () => {
    const plan = counts({ passed: 7, failed: 2, blocked: 1, notRun: 1, notApplicable: 4 })
    const result = goNoGo(settings([
      { kind: "openBugs", maxSeverity: 1, noSeverityHolds: true },
      { kind: "passRate", atLeast: 60 },
      { kind: "failed", atMost: 0 },
      { kind: "blocked", atMost: 1 },
      { kind: "notRun", atMost: 0 },
    ]), plan, open)
    expect(result.criteria.map(c => [c.rule, c.actual, c.met])).toEqual([
      ["Every Bug of severity 1, or with no severity, is Closed.", "No Bug fails the exit criteria.", true],
      ["At least 60% of the points pass.", "63% of the points pass.", true],
      ["No point fails.", "2 points fail.", false],
      ["At most 1 point is blocked.", "1 point is blocked.", true],
      ["Every point has run.", "1 point is not run.", false],
    ])
    expect(result.verdict).toBe("noGo")
  })

  it("words a count of one, of many and of none", () => {
    const words = (c: Partial<Counts>, criterion: Criterion) => goNoGo(settings([criterion]), counts(c), []).criteria[0]
    expect(words({ failed: 1 }, { kind: "failed", atMost: 3 })).toMatchObject({ rule: "At most 3 points fail.", actual: "1 point fails." })
    expect(words({ passed: 3 }, { kind: "failed", atMost: 1 })).toMatchObject({ rule: "At most 1 point fails.", actual: "None of the 3 points fails." })
    expect(words({ blocked: 2 }, { kind: "blocked", atMost: 0 })).toMatchObject({ rule: "No point is blocked.", actual: "2 points are blocked." })
    expect(words({ notRun: 3 }, { kind: "notRun", atMost: 5 })).toMatchObject({ rule: "At most 5 points are not run.", actual: "3 points are not run." })
    expect(words({ passed: 1 }, { kind: "notRun", atMost: 0 })).toMatchObject({ actual: "The one point has run.", met: true })
  })

  it("never repeats its rule when met at none, and says how many points apply instead", () => {
    const words = (c: Partial<Counts>, criterion: Criterion) => goNoGo(settings([criterion]), counts(c), []).criteria[0]
    const plan = { passed: 12, notRun: 0, notApplicable: 4 }
    expect(words(plan, { kind: "notRun", atMost: 0 })).toMatchObject({ rule: "Every point has run.", actual: "All 12 points have run.", met: true })
    expect(words(plan, { kind: "failed", atMost: 0 })).toMatchObject({ rule: "No point fails.", actual: "None of the 12 points fails.", met: true })
    expect(words(plan, { kind: "blocked", atMost: 0 })).toMatchObject({ rule: "No point is blocked.", actual: "None of the 12 points is blocked.", met: true })
    expect(words({ failed: 1 }, { kind: "blocked", atMost: 0 })).toMatchObject({ actual: "The one point is not blocked." })
    expect(words({ passed: 1 }, { kind: "failed", atMost: 0 })).toMatchObject({ actual: "The one point does not fail." })
    for (const kind of ["failed", "blocked", "notRun"] as const) {
      const result = words(plan, { kind, atMost: 0 })
      expect(result.actual).not.toBe(result.rule)
    }
  })

  it("says no point applies when the plan has none, beside the untested line, and that nothing has run", () => {
    const result = goNoGo(DEFAULT_SETTINGS, counts({ notApplicable: 3 }), [])
    expect(result.untested).toBe("Every point of the plan is not applicable.")
    expect(result.criteria.slice(1).map(c => [c.rule, c.actual, c.met])).toEqual([
      ["Every point has run.", "Nothing has run, since no point applies.", false],
      ["No point fails.", "No point applies.", true],
      ["No point is blocked.", "No point applies.", true],
      ["No outcome waits for review.", "No point applies.", true],
    ])
  })

  it("never meets a rule on points not run when the plan has no point", () => {
    for (const atMost of [0, 2]) {
      const row = goNoGo(settings([{ kind: "notRun", atMost }]), counts({ notApplicable: 0 }), []).criteria[0]
      expect([row.actual, row.met]).toEqual(["Nothing has run, since no point applies.", false])
    }
  })

  it("counts two Bugs that hold in the plural", () => {
    const two = [bug(1, 1, "Active", "InProgress"), bug(2, 2, "New", "Proposed")]
    expect(goNoGo(DEFAULT_SETTINGS, counts({}), two).criteria[0].actual).toBe("2 Bugs do not meet the exit criteria.")
  })

  it("fails a pass rate when no point applies", () => {
    const result = goNoGo(settings([{ kind: "passRate", atLeast: 90 }]), counts({ notApplicable: 2 }), [])
    expect(result.criteria[0]).toMatchObject({ met: false, actual: "0% of the points pass." })
  })

  it("says less than 1% pass when one point of many passes", () => {
    const result = goNoGo(settings([{ kind: "passRate", atLeast: 1 }]), counts({ passed: 1, failed: 199 }), [])
    expect(result.criteria[0]).toMatchObject({ met: false, actual: "<1% of the points pass." })
  })

  it("is No go on a plan with no point that applies, whatever its criteria say", () => {
    const empty = goNoGo(DEFAULT_SETTINGS, counts({}), [])
    expect(empty.criteria.filter(c => !c.met).map(c => c.criterion.kind)).toEqual(["notRun"])
    expect(empty).toMatchObject({ verdict: "noGo", untested: "The plan has no test points yet." })
    expect(goNoGo(settings([{ kind: "failed", atMost: 0 }]), counts({ notApplicable: 3 }), [])).toMatchObject({ verdict: "noGo", untested: "Every point of the plan is not applicable." })
    expect(goNoGo(DEFAULT_SETTINGS, counts({ passed: 1, notApplicable: 3 }), [])).toMatchObject({ verdict: "go", untested: null })
  })
})

describe("the defaults of a project", () => {
  it("wait for a retest in the state the project gives, with the default criteria", () => {
    expect(defaultsFor("Resolved")).toBe(DEFAULT_SETTINGS)
    expect(defaultsFor("Ready for retest")).toEqual({ ...DEFAULT_SETTINGS, readyForRetest: "Ready for retest" })
    expect(defaultsFor("")).toEqual({ ...DEFAULT_SETTINGS, readyForRetest: "" })
    expect(defaultsFor("").criteria).toBe(DEFAULT_SETTINGS.criteria)
    expect(Object.isFrozen(defaultsFor(""))).toBe(true)
  })
})

describe("reading a team's saved settings", () => {
  it("gives the default, with no problem, when nothing is saved", () => {
    expect(readPlanSettings(undefined)).toEqual({ settings: DEFAULT_SETTINGS, problems: [] })
    expect(readPlanSettings(null)).toEqual({ settings: DEFAULT_SETTINGS, problems: [] })
  })

  it("has default criteria that fail closed: no open Bug of severity 1 or 2 or with no severity, no point not run, failed or blocked, and no outcome waiting for review", () => {
    expect(DEFAULT_SETTINGS).toEqual({
      version: 1,
      criteria: [
        { kind: "openBugs", maxSeverity: 2, noSeverityHolds: true },
        { kind: "notRun", atMost: 0 },
        { kind: "failed", atMost: 0 },
        { kind: "blocked", atMost: 0 },
        { kind: "waiting", atMost: 0 },
      ],
      readyForRetest: "Resolved",
    })
  })

  it("keeps a team's own saved criteria in place of the defaults", () => {
    const old = { version: 1, criteria: [{ kind: "openBugs", maxSeverity: 2 }, { kind: "notRun", atMost: 0 }], readyForRetest: "Resolved" }
    expect(readPlanSettings(old)).toEqual({ settings: old, problems: [] })
  })

  it("keeps the meaning of a Bug criterion saved before 2.0, so an open Bug with no severity leaves the verdict as it was", () => {
    const old = readPlanSettings({ version: 1, criteria: [{ kind: "openBugs", maxSeverity: 2 }, { kind: "notRun", atMost: 0 }], readyForRetest: "Resolved" }).settings
    const issue = bug(68, null, "To Do", "Proposed")
    const result = goNoGo(old, counts({ passed: 3 }), [issue])
    expect(result.verdict).toBe("go")
    expect(result.criteria[0]).toMatchObject({ met: true, rule: "Every Bug of severity 1 to 2 is Closed.", actual: "No Bug fails the exit criteria." })
  })

  it("holds an open Bug with no severity under a saved Bug criterion that says so", () => {
    const saved = readPlanSettings({ version: 1, criteria: [{ kind: "openBugs", maxSeverity: 2, noSeverityHolds: true }], readyForRetest: "Resolved" }).settings
    expect(saved.criteria).toEqual([{ kind: "openBugs", maxSeverity: 2, noSeverityHolds: true }])
    const result = goNoGo(saved, counts({ passed: 3 }), [bug(68, null, "To Do", "Proposed")])
    expect(result.verdict).toBe("noGo")
    expect(result.criteria[0].rule).toBe("Every Bug of severity 1 to 2, or with no severity, is Closed.")
  })

  it("reads a good document and ignores the storage fields", () => {
    const saved = { id: "41", __etag: 3, version: 1, criteria: [{ kind: "passRate", atLeast: 95 }, { kind: "blocked", atMost: 0 }], readyForRetest: "Ready to test" }
    expect(readPlanSettings(saved)).toEqual({
      settings: { version: 1, criteria: [{ kind: "passRate", atLeast: 95 }, { kind: "blocked", atMost: 0 }], readyForRetest: "Ready to test" },
      problems: [],
    })
  })

  it("falls back to the default criteria when the list is missing or empty", () => {
    expect(readPlanSettings({ version: 1, readyForRetest: "Resolved" }).settings.criteria).toEqual(DEFAULT_SETTINGS.criteria)
    expect(readPlanSettings({ version: 1, criteria: [] })).toEqual({ settings: DEFAULT_SETTINGS, problems: [] })
  })

  it("leaves out a criterion it cannot use and names the problem in one sentence", () => {
    const { settings: read, problems } = readPlanSettings({
      version: 1,
      criteria: [
        { kind: "openBugs", maxSeverity: 0 },
        { kind: "speed" },
        "fast",
        { kind: "passRate", atLeast: 101 },
        { kind: "failed", atMost: 1.5 },
        { kind: "notRun", atMost: 2 },
        { kind: "waiting", atMost: -1 },
        { kind: "waiting", atMost: 1 },
      ],
    })
    expect(read.criteria).toEqual([{ kind: "notRun", atMost: 2 }, { kind: "waiting", atMost: 1 }])
    expect(problems).toEqual([
      "Criterion 1 needs a severity level from 1 to 4, so it is left out.",
      "Criterion 2 has a kind this page does not know, so it is left out.",
      "Criterion 3 is not a criterion, so it is left out.",
      "Criterion 4 needs a percent from 0 to 100, so it is left out.",
      "Criterion 5 needs a whole number of points, 0 or more, so it is left out.",
      "Criterion 7 needs a whole number of outcomes, 0 or more, so it is left out.",
    ])
  })

  it("keeps the default criteria when every saved criterion is left out", () => {
    const { settings: read, problems } = readPlanSettings({ version: 1, criteria: [{ kind: "speed" }] })
    expect(read.criteria).toEqual(DEFAULT_SETTINGS.criteria)
    expect(problems).toHaveLength(1)
  })

  it("names a document it cannot read and gives the default", () => {
    expect(readPlanSettings("go")).toEqual({ settings: DEFAULT_SETTINGS, problems: ["The saved settings cannot be read, so the defaults apply."] })
    expect(readPlanSettings({ version: 2, criteria: [] })).toEqual({
      settings: DEFAULT_SETTINGS,
      problems: ["The saved settings are from a newer version of this page, so the defaults apply."],
    })
    expect(readPlanSettings({ version: 1, criteria: "all" }).problems).toEqual(["The saved criteria are not a list, so the default criteria apply."])
    expect(readPlanSettings({ version: 1, readyForRetest: "  " })).toEqual({
      settings: DEFAULT_SETTINGS,
      problems: ["The saved ready-for-retest state is empty, so Resolved applies."],
    })
  })
})
