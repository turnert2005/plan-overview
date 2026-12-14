// The readers of Azure DevOps responses (src/adapt.ts). Each response here is invented in the shape
// the REST clients return; no name, id or value comes from a real organization.

import { describe, expect, it } from "vitest"

import {
  analyticsBase, bugIdsOf, bugStatesOf, bugsOf, caseLinksOf, childrenOf, chunks, dayOf, descriptionOf, isDarkBackground, isoOf, linkedIdsOf, localDay, mapLimit, othersOf,
  otherProjectTypesOf, personOf, planChoices, planIdOf, planInfoOf, planLinkProblemOf, pointsOf, priorityOf, readLayout, readyStateOf, resultsOf, stateCategoryOf, statesBeforeOf, suitesOf, tasksOf, trendUrl,
  testLinksOf, notRunReasonsOf, underTestOf, unreadOf,
} from "../src/adapt"
import { safeHtml } from "../src/html"
import type { Bug, Result } from "../src/model"

const caseItem = (id: number, links: [rel: string, target: number][]) => ({
  id,
  fields: { "System.WorkItemType": "Test Case", "System.Title": `Case ${id}` },
  relations: links.map(([rel, target]) => ({ rel, url: `https://example.test/org/_apis/wit/workItems/${target}`, attributes: {} })),
})

const TESTED_BY = "Microsoft.VSTS.Common.TestedBy-Forward"
const TESTS = "Microsoft.VSTS.Common.TestedBy-Reverse"

describe("dates", () => {
  // Each row is a time Azure DevOps gives, the viewer's time zone and the day that zone gives it. The
  // zones reach 12 hours either side of UTC and past it, and the times fall on both sides of midnight.
  const DAYS: [string, string, string][] = [
    // Noon CST on December 20, as Bug 83's target date was set.
    ["2026-12-20T18:00:00Z", "America/Chicago", "2026-12-20"],
    ["2026-12-20T18:00:00Z", "UTC", "2026-12-20"],
    ["2026-12-20T18:00:00Z", "Etc/GMT+12", "2026-12-20"],
    ["2026-12-20T18:00:00Z", "Pacific/Auckland", "2026-12-21"],
    ["2026-12-20T18:00:00Z", "Pacific/Kiritimati", "2026-12-21"],
    // Midnight in Chicago, as a day picked under a profile in that zone is kept, and a second before it.
    ["2026-12-20T06:00:00Z", "America/Chicago", "2026-12-20"],
    ["2026-12-20T05:59:59Z", "America/Chicago", "2026-12-19"],
    ["2026-07-04T05:00:00Z", "America/Chicago", "2026-07-04"],
    // Exactly midnight UTC is a date written with no time of day, as a bare date from a REST client or
    // a day picked under a UTC profile is kept, so it is the day it names in every zone (decision 65).
    ["2026-12-20T00:00:00Z", "UTC", "2026-12-20"],
    ["2026-12-20T00:00:00Z", "America/Chicago", "2026-12-20"],
    ["2026-12-20T00:00:00Z", "Pacific/Pago_Pago", "2026-12-20"],
    ["2026-12-20T00:00:00Z", "Etc/GMT+12", "2026-12-20"],
    ["2026-12-20T00:00:00Z", "Pacific/Kiritimati", "2026-12-20"],
    ["2026-12-20T00:00:00.000Z", "America/Chicago", "2026-12-20"],
    ["2026-12-20T00:00:00+00:00", "America/Chicago", "2026-12-20"],
    ["2026-12-20", "America/Chicago", "2026-12-20"],
    // A moment either side of midnight UTC is a time again, read in the viewer's zone.
    ["2026-12-20T00:00:00.001Z", "America/Chicago", "2026-12-19"],
    ["2026-12-20T00:00:01Z", "America/Chicago", "2026-12-19"],
    ["2026-12-19T23:59:59.999Z", "America/Chicago", "2026-12-19"],
    ["2026-12-20T00:00:01Z", "Pacific/Kiritimati", "2026-12-20"],
    // The first and last minutes of a day 12 hours behind UTC, 14 hours ahead and half an hour off.
    ["2026-12-20T11:59:00Z", "Etc/GMT+12", "2026-12-19"],
    ["2026-12-20T12:00:00Z", "Etc/GMT+12", "2026-12-20"],
    ["2026-12-19T09:59:00Z", "Pacific/Kiritimati", "2026-12-19"],
    ["2026-12-19T10:00:00Z", "Pacific/Kiritimati", "2026-12-20"],
    ["2026-12-19T18:29:00Z", "Asia/Kolkata", "2026-12-19"],
    ["2026-12-19T18:30:00Z", "Asia/Kolkata", "2026-12-20"],
  ]

  it.each(DAYS)("reads %s as the day %s gives it, %s", (when, timeZone, day) => {
    expect(dayOf(when, timeZone)).toBe(day)
    expect(dayOf(new Date(when), timeZone)).toBe(day)
  })

  it("has no day for a missing, unreadable or placeholder date", () => {
    expect(dayOf(undefined, "UTC")).toBeNull()
    expect(dayOf("", "UTC")).toBeNull()
    expect(dayOf("not a date", "UTC")).toBeNull()
    expect(dayOf("0001-01-01T00:00:00", "UTC")).toBeNull()
  })

  it("writes a time as toISOString does, so two times compare as strings", () => {
    expect(isoOf("2026-12-03T14:00:00Z")).toBe("2026-12-03T14:00:00.000Z")
    expect(isoOf(new Date("2026-12-03T14:00:00.5Z"))).toBe("2026-12-03T14:00:00.500Z")
    expect(isoOf(null)).toBeNull()
  })

  it("names today in the viewer's own time zone", () => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    expect(localDay(new Date(2026, 11, 3, 12), zone)).toBe("2026-12-03")
    expect(localDay(new Date(2026, 0, 5, 0, 1), zone)).toBe("2026-01-05")
    expect(localDay(new Date("2026-12-04T03:00:00Z"), "America/Chicago")).toBe("2026-12-03")
    expect(localDay(new Date("2026-12-03T11:00:00Z"), "Pacific/Kiritimati")).toBe("2026-12-04")
  })
})

describe("people and text", () => {
  it("reads a person from an identity or from a name with an address, and keeps no address", () => {
    expect(personOf({ displayName: " Tester A " })).toEqual({ name: "Tester A" })
    expect(personOf("Tester B <tester.b@example.test>")).toEqual({ name: "Tester B" })
    expect(personOf({ displayName: "" })).toBeNull()
    expect(personOf(undefined)).toBeNull()
  })
})

describe("the plan and the picker", () => {
  it("reads a plan's description as it is, its dates, iteration, owner and state", () => {
    expect(planInfoOf({
      id: 41, name: "Checkout release", description: "<p>Pay by card.</p>",
      startDate: "2026-11-23T00:00:00Z", endDate: new Date("2026-12-11T00:00:00Z"), iteration: "Store\\Release 4", owner: { displayName: "Tester A" }, state: "Active",
    }, "UTC")).toEqual({ id: 41, name: "Checkout release", description: "<p>Pay by card.</p>", startDate: "2026-11-23", endDate: "2026-12-11", active: true, iteration: "Store\\Release 4", owner: { name: "Tester A" } })
    expect(planInfoOf({ id: 42, name: "Old release", state: "Inactive" }, "UTC").active).toBe(false)
    expect(planInfoOf({ id: 43, name: "New release" }, "UTC").active).toBe(true)
  })

  it("keeps the id of the owner's account, which tells the page whose round dates count", () => {
    expect(planInfoOf({ id: 41, name: "Checkout release", owner: { displayName: "Tester A", id: "owner-1" } }, "UTC").ownerId).toBe("owner-1")
    expect(planInfoOf({ id: 41, name: "Checkout release", owner: { displayName: "Tester A", id: " " } }, "UTC")).not.toHaveProperty("ownerId")
    expect(planInfoOf({ id: 41, name: "Checkout release" }, "UTC")).not.toHaveProperty("ownerId")
  })

  it("shows tags typed in a plan's description as text, reading it from the plan's work item", () => {
    // The plan's work item keeps typed angle brackets escaped, while the Test Plans read gives them
    // back as tags, so a typed script would swallow the text up to the next typed close.
    const typed = "<p>end &lt;script&gt; tail one</p><p>tail two &lt;script&gt;bad()&lt;/script&gt; tail three</p>"
    const plan = { id: 79, name: "Release plan", description: "<p>end <script> tail one</p><p>tail two <script>bad()</script> tail three</p>" }
    const shown = safeHtml(descriptionOf(plan, { id: 79, fields: { "System.Description": typed } }))
    for (const words of ["end &lt;script&gt; tail one", "tail two &lt;script&gt;bad()&lt;/script&gt; tail three"]) expect(shown).toContain(words)
    expect(shown).not.toContain("<script")
    // With no work item read, or no description on it, the description the Test Plans read gives stands.
    expect(descriptionOf(plan, null)).toBe(plan.description)
    expect(descriptionOf(plan, { id: 79, fields: {} })).toBe(plan.description)
  })

  it("reads a plan's dates as the days the viewer's time zone gives them", () => {
    const plan = { id: 119, name: "Large plan", startDate: "2026-12-14T18:00:00Z", endDate: "2026-12-20T18:00:00Z" }
    expect(planInfoOf(plan, "America/Chicago")).toMatchObject({ startDate: "2026-12-14", endDate: "2026-12-20" })
    expect(planInfoOf(plan, "Pacific/Auckland")).toMatchObject({ startDate: "2026-12-15", endDate: "2026-12-21" })
  })

  it("reads a plan date stored at exactly midnight UTC as the day it names in every zone", () => {
    const plan = { id: 120, name: "Dated plan", startDate: "2026-12-14T00:00:00Z", endDate: new Date("2026-12-20T00:00:00Z") }
    for (const zone of ["America/Chicago", "UTC", "Pacific/Auckland", "Etc/GMT+12"]) {
      expect(planInfoOf(plan, zone)).toMatchObject({ startDate: "2026-12-14", endDate: "2026-12-20" })
    }
  })

  it("offers every plan, the active ones first, each by name, and opens the active plan changed last", () => {
    expect(planChoices([
      { id: 3, name: "Release 10", state: "Active", updatedDate: "2026-12-01T10:00:00Z" },
      { id: 4, name: "release 9", state: "Inactive", updatedDate: "2026-12-03T10:00:00Z" },
      { id: 5, name: "Release 2", state: "Active", updatedDate: "2026-12-02T10:00:00Z" },
      { id: 6, name: "Release 1", state: "Inactive", updatedDate: "2026-11-03T10:00:00Z" },
      { id: 8, name: "Hotfix" },
    ])).toEqual({
      plans: [
        { id: 8, name: "Hotfix", active: true },
        { id: 5, name: "Release 2", active: true },
        { id: 3, name: "Release 10", active: true },
        { id: 6, name: "Release 1", active: false },
        { id: 4, name: "release 9", active: false },
      ],
      defaultId: 5,
    })
  })

  it("opens the newest plan when none is active or dated, and none when there are no plans", () => {
    expect(planChoices([{ id: 7, name: "B", state: "Inactive" }, { id: 9, name: "A", state: "Inactive" }]).defaultId).toBe(9)
    expect(planChoices([])).toEqual({ plans: [], defaultId: null })
  })

  it("reads the plan the URL names, and nothing else", () => {
    expect(planIdOf({ planId: "41" })).toBe(41)
    expect(planIdOf({ planId: " 41 " })).toBe(41)
    expect(planIdOf({ planId: "41abc" })).toBeNull()
    expect(planIdOf({ planId: "0" })).toBeNull()
    expect(planIdOf({})).toBeNull()
    expect(planIdOf(undefined)).toBeNull()
  })

  it("says when the link's planId is not a plan id, and nothing when it is one or is missing", () => {
    for (const value of ["abc", "-5", "22.5", "0"]) {
      expect(planLinkProblemOf({ planId: value })).toBe(`The link names plan "${value}", which is not a plan id, so the plan changed last opens instead.`)
    }
    expect(planLinkProblemOf({ planId: "x".repeat(60) })).toBe(`The link names plan "${"x".repeat(24)}...", which is not a plan id, so the plan changed last opens instead.`)
    expect(planLinkProblemOf({ planId: "41" })).toBe("")
    expect(planLinkProblemOf({ planId: " 41 " })).toBe("")
    expect(planLinkProblemOf({ planId: "" })).toBe("")
    expect(planLinkProblemOf({})).toBe("")
    expect(planLinkProblemOf(undefined)).toBe("")
  })

  it("keeps a viewer's choice of view, and opens the one-page view otherwise", () => {
    expect(readLayout("tabs")).toBe("tabs")
    expect(readLayout("page")).toBe("page")
    expect(readLayout(undefined)).toBe("page")
    expect(readLayout({ layout: "tabs" })).toBe("page")
  })
})

describe("suites and points", () => {
  it("reads each suite's parent and requirement", () => {
    expect(suitesOf([
      { id: 1, name: "Root" },
      { id: 2, name: "Sign in", parentSuite: { id: 1 }, requirementId: 7 },
      { id: 3, name: "Payment", parentSuite: { id: 1 }, requirementId: 0 },
    ])).toEqual([
      { id: 1, name: "Root", parentId: null, requirementId: null },
      { id: 2, name: "Sign in", parentId: 1, requirementId: 7 },
      { id: 3, name: "Payment", parentId: 1, requirementId: null },
    ])
  })

  it("reads a point's suite, case, configuration, tester and outcome, by name or by number", () => {
    expect(pointsOf([
      { id: 1, testSuite: { id: 2 }, testCaseReference: { id: 101, name: "Sign in with email" }, configuration: { name: "Chrome" }, tester: { displayName: "Tester A" }, results: { outcome: "passed" } },
      { id: 2, testCaseReference: { id: 102, name: "Reset a password" }, configuration: { name: "Edge" }, results: { outcome: 7 } },
      { id: 3, testSuite: { id: 2 }, testCaseReference: { id: 103 }, results: {} },
    ], 1)).toEqual([
      { id: 1, suiteId: 2, caseId: 101, caseTitle: "Sign in with email", configuration: "Chrome", tester: { name: "Tester A" }, outcome: "passed" },
      { id: 2, suiteId: 1, caseId: 102, caseTitle: "Reset a password", configuration: "Edge", tester: null, outcome: "blocked" },
      { id: 3, suiteId: 2, caseId: 103, caseTitle: "Test case 103", configuration: "", tester: null, outcome: "notRun" },
    ])
  })

  it("keeps the name of an outcome counted as failed that is not Failed, such as Inconclusive", () => {
    expect(pointsOf([
      { id: 5, testSuite: { id: 2 }, testCaseReference: { id: 105, name: "Pay by card" }, results: { outcome: "Inconclusive" } },
      { id: 6, testSuite: { id: 2 }, testCaseReference: { id: 106, name: "Pay by voucher" }, results: { outcome: 5 } },
    ], 1).map(p => [p.outcome, p.outcomeName])).toEqual([["failed", "Inconclusive"], ["failed", "Timeout"]])
    expect(resultsOf([{ id: 100002, testCase: { id: "105" }, outcome: "Inconclusive", completedDate: "2026-12-03T09:00:00Z" }], 12)[0]).toMatchObject({ outcome: "failed", outcomeName: "Inconclusive" })
    expect("outcomeName" in resultsOf([{ id: 100003, testCase: { id: "105" }, outcome: "Failed", completedDate: "2026-12-03T09:00:00Z" }], 12)[0]).toBe(false)
  })

  it("leaves out a point with no case", () => {
    expect(pointsOf([{ id: 4, testSuite: { id: 2 }, results: { outcome: "passed" } }], 1)).toEqual([])
  })
})

describe("results", () => {
  it("reads a result's run, point, case, outcome, time, build, comment and Bugs, whose ids come as text", () => {
    expect(resultsOf([{
      id: 100000, testRun: { id: "12" }, testPoint: { id: "3" }, testCase: { id: "102" }, outcome: "Failed",
      completedDate: "2026-12-03T14:00:00Z", configuration: { name: "Chrome" }, build: { id: "503", name: "4.2.3" },
      comment: "Fails on the second page.", associatedBugs: [{ id: "202" }, { id: "x" }],
    }], 12)).toEqual([{
      id: 100000, runId: 12, pointId: 3, caseId: 102, outcome: "failed", completed: "2026-12-03T14:00:00.000Z",
      configuration: "Chrome", build: { id: 503, number: "4.2.3" }, comment: "Fails on the second page.", bugIds: [202],
    }])
  })

  it("takes the run asked for, a result with no point or build, and the start of a result not yet completed", () => {
    expect(resultsOf([{ id: 100001, testCase: { id: "101" }, outcome: "InProgress", completedDate: "0001-01-01T00:00:00", startedDate: "2026-12-03T09:00:00Z" }], 12)).toEqual([{
      id: 100001, runId: 12, pointId: null, caseId: 101, outcome: "notRun", completed: "2026-12-03T09:00:00.000Z", configuration: "", build: null, comment: "", bugIds: [],
    }])
  })

  it("marks each result of a run whose name starts with Roll-up, as a team names a roll-up run", () => {
    const result = { id: 100004, testCase: { id: "101" }, outcome: "Passed", completedDate: "2026-12-03T09:00:00Z" }
    for (const name of ["Roll-up for sign-off", "  roll-up 4.2.3", "ROLL-UP"]) expect(resultsOf([result], 8, name)[0].namedRollUp).toBe(true)
    for (const name of ["Sprint 4 roll-up", "Rollup for sign-off", "Roll up", ""]) expect("namedRollUp" in resultsOf([result], 8, name)[0]).toBe(false)
    expect("namedRollUp" in resultsOf([result], 8)[0]).toBe(false)
  })

  it("carries the name of each result's run, the run's own before the one the result gives", () => {
    const result = { id: 100005, testRun: { id: "9", name: "UAT round 1" }, testCase: { id: "101" }, outcome: "Passed", completedDate: "2026-12-03T09:00:00Z" }
    expect(resultsOf([result], 9, "UAT round 2")[0].runName).toBe("UAT round 2")
    expect(resultsOf([result], 9)[0].runName).toBe("UAT round 1")
    expect("runName" in resultsOf([{ ...result, testRun: { id: "9" } }], 9)[0]).toBe(false)
  })

  // The list of a plan's runs may come without their names, while each result names its run.
  it("takes the run's name from the result when the run comes without one", () => {
    const result = { id: 100005, testRun: { id: "8", name: "Roll-up for sign-off" }, testCase: { id: "101" }, outcome: "Passed", completedDate: "2026-12-03T09:00:00Z" }
    expect(resultsOf([result], 8)[0].namedRollUp).toBe(true)
    expect("namedRollUp" in resultsOf([result], 8, "Sprint 4")[0]).toBe(false)
  })

  it("names the tester who ran a result and the account that last changed it, when Azure DevOps names them", () => {
    const result = { id: 100006, testCase: { id: "101" }, outcome: "Passed", completedDate: "2026-12-03T09:00:00Z" }
    expect(resultsOf([{ ...result, runBy: { displayName: "Tester A" }, lastUpdatedBy: { displayName: " Reviewer A " } }], 9)[0]).toMatchObject({ runBy: { name: "Tester A" }, lastUpdatedBy: { name: "Reviewer A" } })
    const none = resultsOf([{ ...result, runBy: { displayName: "" }, lastUpdatedBy: null }], 9)[0]
    expect("runBy" in none || "lastUpdatedBy" in none).toBe(false)
  })

  it("leaves out a result with no case or no time", () => {
    expect(resultsOf([{ id: 1, outcome: "Passed", completedDate: "2026-12-03T09:00:00Z" }, { id: 2, testCase: { id: "101" }, outcome: "Passed" }], 12)).toEqual([])
  })
})

describe("Bugs", () => {
  const results = (bugIds: number[], caseId: number): Result => ({
    id: caseId * 10, runId: 1, pointId: null, caseId, outcome: "failed", completed: "2026-12-03T09:00:00.000Z", configuration: "", build: null, comment: "", bugIds,
  })

  it("finds the work items each case links by Tests, Tested By or Related, and no other link", () => {
    const links = caseLinksOf([
      caseItem(101, [[TESTS, 201], ["System.LinkTypes.Related", 205], ["System.LinkTypes.Hierarchy-Reverse", 206]]),
      caseItem(102, [[TESTED_BY, 201], [TESTS, 202]]),
      null,
    ])
    expect([...links]).toEqual([[201, [101, 102]], [205, [101]], [202, [102]]])
  })

  it("finds the work items each case links by Tests or Tested By, and leaves out those it only relates to", () => {
    const links = testLinksOf([
      caseItem(101, [[TESTS, 201], ["System.LinkTypes.Related", 205], ["System.LinkTypes.Hierarchy-Reverse", 206]]),
      caseItem(102, [[TESTED_BY, 201], [TESTS, 202]]),
      null,
    ])
    expect([...links]).toEqual([[201, [101, 102]], [202, [102]]])
  })

  it("reads the reason each case's tags give for its points not run, and skips a case with none or one not read", () => {
    const tagged = (id: number, tags?: unknown) => ({ id, fields: tags === undefined ? {} : { "System.Tags": tags } })
    const reasons = notRunReasonsOf([
      tagged(101, "Smoke; Not run: Waiting on test data"),
      tagged(102, "Regression"),
      tagged(103),
      null,
      { fields: { "System.Tags": "Not run: Device on loan" } },
      tagged(104, "Not run: Waiting on test data; Not run: Device on loan"),
    ])
    expect([...reasons]).toEqual([[101, "Waiting on test data"], [104, "Device on loan and Waiting on test data"]])
  })

  it("asks for the Bugs the cases link, those the results are associated with and the children of the linked work items, once each", () => {
    expect(bugIdsOf(new Map([[202, [102]], [201, [101]]]), [results([203, 201], 103)], new Map([[204, 303], [202, 303]]))).toEqual([201, 202, 203, 204])
  })

  it("puts each state in its category, and guesses from the name when the type's states could not be read", () => {
    const categories = new Map([["Bug", new Map([["Closed", "Completed"], ["Fixed", "Resolved"]])]])
    expect(stateCategoryOf("Bug", "Fixed", categories)).toBe("Resolved")
    expect(stateCategoryOf("Bug", "Closed", categories)).toBe("Completed")
    expect(stateCategoryOf("Bug", "Triage", categories)).toBe("InProgress")
    expect(stateCategoryOf("Defect", "Closed", new Map())).toBe("Completed")
    expect(stateCategoryOf("Defect", "Done", new Map())).toBe("Completed")
    expect(stateCategoryOf("Defect", "Removed", new Map())).toBe("Removed")
    expect(stateCategoryOf("Defect", "Resolved", new Map())).toBe("Resolved")
    expect(stateCategoryOf("Defect", "New", new Map())).toBe("Proposed")
    expect(stateCategoryOf("Defect", "Active", new Map())).toBe("InProgress")
  })

  // The Bug types of the processes Microsoft ships, with each state's category as Azure DevOps gives it.
  const AGILE = new Map([["Bug", new Map([["New", "Proposed"], ["Active", "InProgress"], ["Resolved", "Resolved"], ["Closed", "Completed"]])]])
  const SCRUM = new Map([["Bug", new Map([["New", "Proposed"], ["Approved", "Proposed"], ["Committed", "InProgress"], ["Done", "Completed"], ["Removed", "Removed"]])]])
  const BASIC = new Map([["Issue", new Map([["To Do", "Proposed"], ["Doing", "InProgress"], ["Done", "Completed"]])]])

  it("takes the default retest state from the first state in the Resolved category of the project's Bug types", () => {
    expect(readyStateOf(["Bug"], AGILE)).toBe("Resolved")
    expect(readyStateOf(["Bug"], SCRUM)).toBe("")
    expect(readyStateOf(["Issue"], BASIC)).toBe("")
    const custom = new Map([...AGILE, ["Defect", new Map([["Open", "Proposed"], ["Ready for retest", "Resolved"], ["Fixed", "Resolved"]])]])
    expect(readyStateOf(["Defect", "Bug"], custom)).toBe("Ready for retest")
    expect(readyStateOf(["Bug", "Defect"], custom)).toBe("Resolved")
  })

  it("keeps Resolved as the default retest state when the page could not read every Bug type's states", () => {
    expect(readyStateOf(["Bug"], new Map())).toBe("Resolved")
    expect(readyStateOf(["Bug", "Issue"], BASIC)).toBe("Resolved")
  })

  it("lists every state of the project's Bug types once, in the types' order, or nothing when one type's states could not be read", () => {
    const both = new Map([...SCRUM, ["Defect", new Map([["New", "Proposed"], ["Triage", "InProgress"], ["Done", "Completed"]])]])
    expect(bugStatesOf(["Bug", "Defect"], both)).toEqual(["New", "Approved", "Committed", "Done", "Removed", "Triage"])
    expect(bugStatesOf(["Defect", "Bug"], both)).toEqual(["New", "Triage", "Done", "Approved", "Committed", "Removed"])
    expect(bugStatesOf(["Bug", "Issue"], SCRUM)).toBeNull()
    expect(bugStatesOf([], new Map())).toBeNull()
  })

  it("reads each Bug with its severity, priority, state, owner, target date, cases and Acceptance Criteria, and leaves out what is not a Bug", () => {
    const items = [
      { id: 201, fields: {
        "System.WorkItemType": "Bug", "System.Title": "Card form rejects a valid card", "System.State": "Resolved",
        "System.AssignedTo": { displayName: "Developer A" }, "Microsoft.VSTS.Common.Severity": "2 - High", "Microsoft.VSTS.Common.Priority": 1,
        "Microsoft.VSTS.Scheduling.TargetDate": "2026-12-08T07:00:00Z", "Microsoft.VSTS.Common.AcceptanceCriteria": "<div>A valid card is accepted.</div>",
      } },
      { id: 202, fields: { "System.WorkItemType": "Bug", "System.Title": "Receipt prints twice", "System.State": "Active", "Microsoft.VSTS.Scheduling.DueDate": "2026-12-09T00:00:00Z", "Microsoft.VSTS.Common.AcceptanceCriteria": 7 } },
      { id: 203, fields: { "System.WorkItemType": "Task", "System.Title": "Order test cards", "System.State": "Active" } },
      null,
    ]
    const categories = new Map([["Bug", new Map([["Resolved", "Resolved"], ["Active", "InProgress"]])]])
    expect(bugsOf(items, new Set(["Bug"]), categories, new Map([[201, [101, 102]]]), [results([201], 103), results([202], 104)], new Map(), "UTC")).toEqual([
      { id: 201, type: "Bug", title: "Card form rejects a valid card", state: "Resolved", stateCategory: "Resolved", severity: 2, priority: 1, assignedTo: { name: "Developer A" }, targetDate: "2026-12-08", caseIds: [101, 102, 103], under: null, acceptanceCriteria: "<div>A valid card is accepted.</div>" },
      { id: 202, type: "Bug", title: "Receipt prints twice", state: "Active", stateCategory: "InProgress", severity: null, priority: null, assignedTo: null, targetDate: "2026-12-09", caseIds: [104], under: null, acceptanceCriteria: "" },
    ])
  })

  it("reads a Bug's priority as a whole number, 1 first, and as none when the field is empty, missing or not a number", () => {
    expect([1, 4, "2", " 3 ", 0].map(priorityOf)).toEqual([1, 4, 2, 3, 0])
    expect([null, undefined, "", "High", 2.5, -1, "2 - High", {}].map(priorityOf)).toEqual([null, null, null, null, null, null, null, null])
  })

  it("reads a Bug's target date as the day the viewer's time zone gives it", () => {
    const items = [{ id: 83, fields: { "System.WorkItemType": "Bug", "System.Title": "Bug", "System.State": "Active", "Microsoft.VSTS.Scheduling.TargetDate": "2026-12-20T18:00:00Z" } }]
    const read = (timeZone: string) => bugsOf(items, new Set(["Bug"]), new Map(), new Map(), [results([83], 101)], new Map(), timeZone)[0].targetDate
    expect(read("America/Chicago")).toBe("2026-12-20")
    expect(read("Pacific/Auckland")).toBe("2026-12-21")
  })

  it("reads a target or due date stored at exactly midnight UTC as the day it names in every zone", () => {
    // A bare date written through REST is kept at midnight UTC and named a day early west of UTC until
    // decision 65, while a time a second later is still read in the viewer's zone.
    const bug = (id: number, field: string, when: string) => ({ id, fields: { "System.WorkItemType": "Bug", "System.Title": "Bug", "System.State": "Active", [field]: when } })
    const items = [
      bug(301, "Microsoft.VSTS.Scheduling.TargetDate", "2026-12-11T00:00:00Z"),
      bug(302, "Microsoft.VSTS.Scheduling.DueDate", "2026-12-11T00:00:00Z"),
      bug(303, "Microsoft.VSTS.Scheduling.TargetDate", "2026-12-11T00:00:01Z"),
    ]
    const read = (timeZone: string) => bugsOf(items, new Set(["Bug"]), new Map(), new Map(), [results([301, 302, 303], 101)], new Map(), timeZone).map(b => b.targetDate)
    expect(read("America/Chicago")).toEqual(["2026-12-11", "2026-12-11", "2026-12-10"])
    expect(read("Pacific/Auckland")).toEqual(["2026-12-11", "2026-12-11", "2026-12-11"])
    expect(read("UTC")).toEqual(["2026-12-11", "2026-12-11", "2026-12-11"])
  })

  it("puts the state of a Bug from another project in the category that project gives it", () => {
    // The plan's project has Verified as a state in progress, while the other project has it as Completed.
    const home = new Map([["Bug", new Map([["Verified", "InProgress"]])]])
    const elsewhere = new Map([["Other", new Map([["Bug", new Map([["Verified", "Completed"], ["Approved", "Proposed"]])]])], ["Unread", new Map()]])
    const bug = (id: number, project: string, state: string) =>
      ({ id, fields: { "System.WorkItemType": "Bug", "System.Title": `Bug ${id}`, "System.State": state, "System.TeamProject": project } })
    const items = [bug(61, "Home", "Verified"), bug(62, "Other", "Verified"), bug(63, "Other", "Approved"), bug(64, "Unread", "Verified"), bug(65, "Unread", "Done")]
    const found = [results([61, 62, 63, 64, 65], 101)]
    const categories = bugsOf(items, new Set(["Bug"]), home, new Map(), found, new Map(), "UTC", elsewhere).map(b => [b.id, b.stateCategory])
    expect(categories).toEqual([[61, "InProgress"], [62, "Completed"], [63, "Proposed"], [64, "InProgress"], [65, "Completed"]])
    const tested = underTestOf([items[1]], new Set(["Bug"]), home, new Map([[62, [101]]]), [], new Map(), "UTC", elsewhere)
    expect(tested.map(b => [b.id, b.stateCategory])).toEqual([[62, "Completed"]])
  })

  it("names the Bug types to read in each project other than the plan's that a Bug comes from", () => {
    const item = (id: number, project: string, type: string) => ({ id, fields: { "System.WorkItemType": type, "System.TeamProject": project } })
    const items = [item(61, "home", "Bug"), item(62, "Other", "Bug"), item(63, "Other", "Task"), item(64, "Other", "Defect"), item(65, "Third", "Bug"), item(66, "", "Bug"), null]
    const wanted = otherProjectTypesOf(items, new Set(["Bug", "Defect"]), "Home")
    expect([...wanted].map(([project, types]) => [project, [...types]])).toEqual([["Other", ["Bug", "Defect"]], ["Third", ["Bug"]]])
  })

  it("holds a Bug a result of this plan found, and lists apart the Bugs the cases only test or relate to", () => {
    const bug = (id: number, links: { rel: string; url: string }[] | undefined, type = "Bug") => ({
      id,
      fields: { "System.WorkItemType": type, "System.Title": `Bug ${id}`, "System.State": "Active", "Microsoft.VSTS.Common.Severity": "2 - High" },
      relations: links,
    })
    const testedBy = { rel: TESTED_BY, url: "https://example.test/org/_apis/wit/workItems/101" }
    const items = [
      // A fix delivered as a Bug: a case tests it, and no test result is associated with it.
      bug(211, [testedBy]),
      // A defect a test found in another plan, which a case of this plan retests.
      bug(212, [testedBy, { rel: "ArtifactLink", url: "vstfs:///TestManagement/TcmResult/7.100002" }]),
      // A defect a result of this plan is associated with, which a case also tests.
      bug(213, [testedBy]),
      // A defect found outside testing, which a case relates to.
      bug(214, [{ rel: "System.LinkTypes.Related", url: "https://example.test/org/_apis/wit/workItems/104" }]),
      // A defect a result of this plan is associated with, read without its links.
      bug(215, undefined),
      // A story a case relates to is not a Bug.
      bug(216, undefined, "User Story"),
      null,
    ]
    const caseLinks = new Map([[211, [101]], [212, [102]], [213, [103]], [214, [104]], [216, [105]]])
    const found = [results([213], 106), results([215, 213], 107)]
    const ids = (bugs: Bug[]) => bugs.map(b => [b.id, b.caseIds])
    expect(ids(bugsOf(items, new Set(["Bug"]), new Map(), caseLinks, found, new Map(), "UTC"))).toEqual([[213, [103, 106, 107]], [215, [107]]])
    expect(ids(underTestOf(items, new Set(["Bug"]), new Map(), caseLinks, found, new Map(), "UTC"))).toEqual([[211, [101]], [212, [102]], [214, [104]]])
  })

  it("finds each child of the work items linked to the plan, with the work item it sits under", () => {
    const at = (id: number) => `https://example.test/org/_apis/wit/workItems/${id}`
    expect([...childrenOf([
      { id: 303, relations: [
        { rel: "System.LinkTypes.Hierarchy-Forward", url: at(208) },
        { rel: "System.LinkTypes.Hierarchy-Reverse", url: at(300) },
        { rel: "System.LinkTypes.Related", url: at(210) },
        { rel: "System.LinkTypes.Hierarchy-Forward", url: at(209) },
      ] },
      null,
      { id: 304, relations: [{ rel: "System.LinkTypes.Hierarchy-Forward", url: at(208) }, { rel: "System.LinkTypes.Hierarchy-Forward", url: at(211) }] },
      { id: 305 },
    ])]).toEqual([[208, 303], [209, 303], [211, 304]])
  })

  it("holds a Bug whose parent is a work item linked to the plan, once, whether or not a case or a result names it", () => {
    const bug = (id: number, type = "Bug") => ({ id, fields: { "System.WorkItemType": type, "System.Title": `Bug ${id}`, "System.State": "New", "Microsoft.VSTS.Common.Severity": "2 - High" } })
    // A Bug a result found, one no case or result names, one a case tests, one a case tests under no
    // linked work item, and a task under a linked work item.
    const items = [bug(213), bug(217), bug(218), bug(219), bug(220, "Task")]
    const under = new Map([[213, 303], [217, 303], [218, 304], [220, 303]])
    const caseLinks = new Map([[213, [103]], [218, [101]], [219, [102]]])
    const found = [results([213], 106)]
    const rows = (bugs: Bug[]) => bugs.map(b => [b.id, b.caseIds, b.under])
    expect(rows(bugsOf(items, new Set(["Bug"]), new Map(), caseLinks, found, under, "UTC"))).toEqual([[213, [103, 106], 303], [217, [], 303], [218, [101], 304]])
    expect(rows(underTestOf(items, new Set(["Bug"]), new Map(), caseLinks, found, under, "UTC"))).toEqual([[219, [102], null]])
  })

  it("reads each Bug's state as it was, leaving out one that did not exist then", () => {
    expect([...statesBeforeOf([{ id: 201, fields: { "System.State": "Active" } }, null, { id: 202, fields: {} }])]).toEqual([[201, "Active"]])
  })

  // A read that omits what it cannot return gives null for a work item that was deleted or that the
  // viewer may not read, so a Bug would drop out of the verdict with no word.
  it("names each work item asked for that a read did not return, once each and in id order", () => {
    expect(unreadOf([207, 201, 205, 203, 205], [{ id: 201 }, null, { id: 203 }, { fields: {} }, null])).toEqual([205, 207])
    expect(unreadOf([201, 203], [{ id: 203 }, { id: 201 }])).toEqual([])
    expect(unreadOf([], [])).toEqual([])
  })

  it("lists each work item a result names whose type is not a Bug type, with the cases whose results name it, in id order", () => {
    const item = (id: number, type: string, owner?: string) => ({
      id,
      fields: { "System.WorkItemType": type, "System.Title": `${type} ${id}`, "System.State": "Active", "System.AssignedTo": owner ? { displayName: owner } : undefined },
    })
    // Two custom defects that results name, a Bug a result names, a story a case tests and a task under
    // a work item linked to the plan.
    const items = [item(213, "Bug"), item(176, "Defect"), item(76, "Defect", "Developer A"), item(216, "User Story"), item(220, "Task"), null]
    const found = [results([76, 213], 106), results([176, 76], 103), results([76], 106)]
    expect(othersOf(items, new Set(["Bug"]), found)).toEqual([
      { id: 76, type: "Defect", title: "Defect 76", state: "Active", assignedTo: { name: "Developer A" }, caseIds: [103, 106] },
      { id: 176, type: "Defect", title: "Defect 176", state: "Active", assignedTo: null, caseIds: [103] },
    ])
    expect(othersOf(items, new Set(["Bug", "Defect"]), found)).toEqual([])
  })
})

describe("the plan's own links", () => {
  it("lists the work items the plan links, once each, and no file or web link", () => {
    expect(linkedIdsOf({
      id: 41,
      relations: [
        { rel: "System.LinkTypes.Related", url: "https://example.test/org/_apis/wit/workItems/301" },
        { rel: "AttachedFile", url: "https://example.test/org/_apis/wit/attachments/abc" },
        { rel: "System.LinkTypes.Hierarchy-Forward", url: "https://example.test/org/_apis/wit/WorkItems/302" },
        { rel: "System.LinkTypes.Related", url: "https://example.test/org/_apis/wit/workItems/301" },
        { rel: "System.LinkTypes.Related", url: "https://example.test/org/_apis/wit/workItems/41" },
      ],
    })).toEqual([301, 302])
    expect(linkedIdsOf(null)).toEqual([])
  })

  it("reads each linked work item's type, title, state and owner", () => {
    expect(tasksOf([
      { id: 302, fields: { "System.WorkItemType": "Task", "System.Title": "Order test cards", "System.State": "Active", "System.AssignedTo": { displayName: "Tester B" } } },
      null,
      { id: 301, fields: { "System.WorkItemType": "Issue", "System.Title": "Voucher service is down", "System.State": "Doing" } },
    ])).toEqual([
      { id: 301, type: "Issue", title: "Voucher service is down", state: "Doing", assignedTo: null },
      { id: 302, type: "Task", title: "Order test cards", state: "Active", assignedTo: { name: "Tester B" } },
    ])
  })
})

describe("Analytics", () => {
  it("finds the Analytics host of a collection", () => {
    expect(analyticsBase("https://dev.azure.com/sandbox-org/")).toBe("https://analytics.dev.azure.com/sandbox-org/")
    expect(analyticsBase("https://dev.azure.com/sandbox-org")).toBe("https://analytics.dev.azure.com/sandbox-org/")
    expect(analyticsBase("https://sandbox-org.visualstudio.com/")).toBe("https://sandbox-org.analytics.visualstudio.com/")
    expect(analyticsBase("https://tfs.example.test/DefaultCollection/")).toBe("https://tfs.example.test/DefaultCollection/")
  })

  it("asks one project's feed at one version, with the query escaped", () => {
    expect(trendUrl("https://analytics.dev.azure.com/sandbox-org/", "Store Front", "v4.0-preview", "filter(TestPlanId eq 41)"))
      .toBe("https://analytics.dev.azure.com/sandbox-org/Store%20Front/_odata/v4.0-preview/TestPointHistorySnapshot?$apply=filter(TestPlanId%20eq%2041)")
  })
})

describe("the theme", () => {
  it("tells a dark background from a light one", () => {
    expect(isDarkBackground("rgb(30, 30, 30)")).toBe(true)
    expect(isDarkBackground("rgba(32, 31, 30, 1)")).toBe(true)
    expect(isDarkBackground("rgb(255, 255, 255)")).toBe(false)
    expect(isDarkBackground("rgba(0, 0, 0, 0)")).toBe(false)
    expect(isDarkBackground("transparent")).toBe(false)
  })
})

describe("batches", () => {
  it("splits ids into batches of a size", () => {
    expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
    expect(chunks([], 200)).toEqual([])
  })

  it("runs at most a few reads at once and keeps the answers in order", async () => {
    let running = 0
    let most = 0
    const answers = await mapLimit([5, 1, 4, 2, 3], 2, async n => {
      running++
      most = Math.max(most, running)
      await new Promise(resolve => setTimeout(resolve, n))
      running--
      return n * 10
    })
    expect(answers).toEqual([50, 10, 40, 20, 30])
    expect(most).toBe(2)
  })
})
