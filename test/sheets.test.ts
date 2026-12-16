// The sheets of the Excel workbook (src/sheets.ts): every sheet's name and headings pinned to the
// layout number, the Summary, a row for each item of each list, text exactly as Azure DevOps gives it,
// and the sheets of what a plan does not show left out. Every plan, person and work item here is invented.

import { describe, expect, it } from "vitest"

import { DEFAULT_SETTINGS, UNTESTED_RULE } from "../src/gonogo"
import { overview, type Overview, type PlanFacts } from "../src/overview"
import { SINCE_SHOWN, type PageView } from "../src/render"
import { SAMPLE_SINCE, SAMPLE_TODAY, samplePlan } from "../src/sample"
import { LAYOUT, sheetsOf } from "../src/sheets"
import { workbook, type Cell, type Sheet } from "../src/xlsx"
import { entry, unzip } from "./unzip"

const PROJECT = "https://example.test/org/Store/"

const VIEW: PageView = {
  layout: "page",
  tab: "summary",
  plans: [],
  notes: [],
  workItemUrl: id => `${PROJECT}_workitems/edit/${id}`,
  projectUrl: PROJECT,
  project: "Store",
  organization: "Example Org",
  viewer: "Reviewer B",
  today: SAMPLE_TODAY,
  locale: "en-US",
  timeZone: "UTC",
  readAt: "2026-12-03T14:05:09.000Z",
}

const VERSION = "2.2.0"

const WHY = "The criteria cannot be read, so the page shows no verdict."

const over = (facts: PlanFacts = samplePlan(), withheld: string | null = null): Overview => overview(facts, DEFAULT_SETTINGS, SAMPLE_SINCE, withheld)

const sheets = (o: Overview = over(), view: Partial<PageView> = {}) => sheetsOf(o, { ...VIEW, ...view }, VERSION)

function sheet(all: readonly Sheet[], name: string): Sheet {
  const found = all.find(s => s.name === name)
  if (!found) throw new Error(`The workbook has no sheet named ${name}.`)
  return found
}

// A sheet's rows as records by heading, so a test reads a cell by its column's name.
const records = (s: Sheet) => s.rows.map(row => Object.fromEntries(s.columns.map((c, i) => [c.heading, row[i] ?? null])))

// The Summary's values by field, the first of each field.
function summaryOf(all: readonly Sheet[]): Map<string, Cell> {
  const values = new Map<string, Cell>()
  for (const [field, value] of sheet(all, "Summary").rows) if (!values.has(field as string)) values.set(field as string, value)
  return values
}

const inProject = (text: string, path: string) => ({ text, url: `${PROJECT}${path}` })
const item = (id: number, text: string) => ({ text, url: `${PROJECT}_workitems/edit/${id}` })

// Every cell of every sheet, as the text it would show, to find what must never be written.
const allText = (all: readonly Sheet[]) => JSON.stringify(all.map(s => s.rows))

describe("the layout", () => {
  it("pins every sheet's name and headings to layout 3, since the document toolkit reads them", () => {
    const counts = ["Passed", "Failed", "Blocked", "Not run", "Not applicable"]
    expect(LAYOUT).toBe(3)
    expect(Object.fromEntries(sheets().map(s => [s.name, s.columns.map(c => c.heading)]))).toEqual({
      "Summary": ["Field", "Value", "Rule", "What the plan shows"],
      "Suites": ["Suite ID", "Suite", "Depth", "Requirement", ...counts, "Points", "Pass rate"],
      "Cases": ["Case ID", "Case", "Suite ID", "Suite", "Worst outcome", ...counts, "Runs passed", "Runs counted", "Run pass rate"],
      "Bugs": ["Group", "ID", "Type", "Title", "Severity", "State", "Assigned to", "Target date", "Exit criteria", "Cases failed or blocked", "Parent ID", "Cases"],
      "Retest queue": ["Case ID", "Case", "Configuration", "Outcome", "Bugs", "Tester"],
      "Blocked": ["Point ID", "Case ID", "Case", "Configuration", "Waits on", "Work item ID", "Title or note", "Owner"],
      "Linked work items": ["ID", "Type", "Title", "State", "Assigned to"],
      "Since yesterday": ["Change", "ID", "Title", "Configuration", "Was", "Now", "When"],
      "Builds": ["Build", ...counts, "Points", "Earlier results", "Latest result"],
      "Configurations": ["Configuration", ...counts, "Points", "Pass rate"],
      "Trend": ["Day", ...counts, "Points", "Pass rate"],
      "Sign-offs": ["Name", "Role", "When", "Decision", "Exit criteria", "Exit criteria not met", "Pass rate", ...counts, "Waiting for review", "Note", "Status", "Status since", "Reason", "Changed later", "Changed by", "Changed at"],
    })
  })

  it("keeps the sheets in the order of the page, and a filter on every sheet but the Summary", () => {
    const all = sheets()
    expect(all.map(s => s.name)).toEqual(["Summary", "Suites", "Cases", "Bugs", "Retest queue", "Blocked", "Linked work items", "Since yesterday", "Builds", "Configurations", "Trend", "Sign-offs"])
    expect(all.filter(s => s.filter === false).map(s => s.name)).toEqual(["Summary"])
  })

  it("leaves out Builds with one build, Configurations with one configuration and Trend when Analytics could not be read", () => {
    const facts = samplePlan()
    const one: PlanFacts = {
      ...facts,
      points: facts.points.filter(p => p.configuration === "Chrome"),
      results: facts.results.filter(r => r.runId === 3 && r.configuration === "Chrome"),
      trend: null,
    }
    const names = sheets(over(one)).map(s => s.name)
    expect(names).toEqual(["Summary", "Suites", "Cases", "Bugs", "Retest queue", "Blocked", "Linked work items", "Since yesterday", "Sign-offs"])
    expect(sheets(over({ ...one, results: [] })).map(s => s.name)).toEqual(names)
  })

  it("keeps the sheet of a list the page shows when that list is empty, with its headings alone", () => {
    const facts = samplePlan()
    const all = sheets(over({ ...facts, tasks: [], signoffs: [] }))
    expect(sheet(all, "Linked work items").rows).toEqual([])
    expect(sheet(all, "Sign-offs").rows).toEqual([])
  })

  it("makes a workbook Excel can open from every sheet", () => {
    const files = unzip(workbook(sheets(), { title: "Checkout release", created: new Date("2026-12-03T14:05:09.000Z") }))
    expect(entry(files, "xl/workbook.xml")).toContain('<sheet name="Sign-offs" sheetId="12" r:id="rId12"/>')
    expect(entry(files, "xl/worksheets/sheet1.xml")).toContain("Checkout release")
  })
})

describe("the Summary", () => {
  it("sets every value at the left and shows no gridlines, so it reads as a form, and every other sheet keeps its gridlines", () => {
    const all = sheets()
    const summary = sheet(all, "Summary")
    expect(summary.columns.map(c => c.align ?? null)).toEqual([null, "left", null, null])
    expect(summary.gridlines).toBe(false)
    expect(all.filter(s => s.gridlines === false).map(s => s.name)).toEqual(["Summary"])
  })

  it("names the plan, linked into its project, with its project, organization, dates and state", () => {
    const s = summaryOf(sheets())
    expect(s.get("Plan")).toEqual(inProject("Checkout release", "_testPlans/execute?planId=41"))
    expect(s.get("Plan ID")).toBe(41)
    expect(s.get("Project")).toBe("Store")
    expect(s.get("Organization")).toBe("Example Org")
    expect(s.get("Iteration")).toBe("Store\\Release 4")
    expect(s.get("Owner")).toBe("Tester A")
    expect(s.get("Start date")).toEqual({ day: "2026-11-23" })
    expect(s.get("End date")).toEqual({ day: "2026-12-11" })
    expect(s.get("Plan state")).toBe("Active")
  })

  it("names the plan as text when the page has no address for the project", () => {
    expect(summaryOf(sheets(over(), { projectUrl: undefined, project: undefined, organization: undefined })).get("Plan")).toBe("Checkout release")
    const blank = summaryOf(sheets(over(), { project: undefined, organization: undefined }))
    expect(blank.get("Project")).toBeNull()
    expect(blank.get("Organization")).toBeNull()
  })

  it("gives when the page read the plan and when yesterday began on the viewer's clock, and names the zone", () => {
    expect(summaryOf(sheets()).get("As of")).toEqual({ time: "2026-12-03T14:05" })
    const chicago = summaryOf(sheets(over(), { timeZone: "America/Chicago" }))
    expect(chicago.get("As of")).toEqual({ time: "2026-12-03T08:05" })
    expect(chicago.get("Changes since")).toEqual({ time: "2026-12-02T09:00" })
    expect(chicago.get("Time zone")).toBe("America/Chicago")
  })

  it("gives the verdict, the pass rate and the counts as the page does", () => {
    const o = over()
    const s = summaryOf(sheets(o))
    expect([s.get("Decision"), s.get("Exit criteria"), s.get("Exit criteria not met")]).toEqual(["No go", "Not met", 5])
    expect(s.get("Pass rate")).toEqual({ percent: o.passPercent })
    expect(s.get("Points")).toBe(14)
    expect(s.get("Applicable points")).toBe(13)
    expect([s.get("Passed"), s.get("Failed"), s.get("Blocked"), s.get("Not run"), s.get("Not applicable")]).toEqual([6, 3, 3, 1, 1])
    expect(s.get("Waiting for review")).toBe(o.review.waiting)
    expect(s.get("Extension version")).toBe("2.2.0")
    expect(s.get("Layout")).toBe(3)
  })

  it("lists each exit criterion with its rule and what the plan shows, the unmet ones first", () => {
    const settings = { ...DEFAULT_SETTINGS, criteria: [{ kind: "failed" as const, atMost: 10 }, ...DEFAULT_SETTINGS.criteria] }
    const o = overview(samplePlan(), settings, SAMPLE_SINCE)
    const rows = sheet(sheets(o), "Summary").rows.filter(r => r[0] === "Exit criterion")
    expect(rows).toHaveLength(o.gonogo.criteria.length)
    const met = rows.map(r => r[1])
    expect(met.filter(m => m === "Met")).toHaveLength(1)
    expect(met.indexOf("Met")).toBe(met.length - 1)
    for (const c of o.gonogo.criteria) expect(rows).toContainEqual(["Exit criterion", c.met ? "Met" : "Not met", c.rule, c.actual])
  })

  it("puts the rule every plan must meet first when no point applies", () => {
    const rows = sheet(sheets(over({ ...samplePlan(), points: [], results: [] })), "Summary").rows.filter(r => r[0] === "Exit criterion")
    expect(rows[0]).toEqual(["Exit criterion", "Not met", UNTESTED_RULE, "The plan has no test points yet."])
  })

  it("says why there is no verdict, and judges no criterion, when the page cannot read the criteria", () => {
    const all = sheets(over(samplePlan(), WHY))
    const s = summaryOf(all)
    expect(s.get("Exit criteria")).toBe("No verdict")
    expect(s.has("Exit criteria not met")).toBe(false)
    expect(s.get("Why no verdict")).toBe(WHY)
    expect(sheet(all, "Summary").rows.some(r => r[0] === "Exit criterion")).toBe(false)
  })

  it("says Inactive for a plan its team has closed, None until someone decides, and Met for a plan that meets its criteria", () => {
    const facts = samplePlan()
    expect(summaryOf(sheets(over({ ...facts, signoffs: [] }))).get("Decision")).toBe("None")
    expect(summaryOf(sheets(over({ ...facts, plan: { ...facts.plan, active: false } }))).get("Plan state")).toBe("Inactive")
    const go = overview(facts, { ...DEFAULT_SETTINGS, criteria: [] }, SAMPLE_SINCE)
    expect(go.gonogo.verdict).toBe("go")
    expect(summaryOf(sheets(go)).get("Exit criteria")).toBe("Met")
  })

  it("says the Bug changes are missing when Azure DevOps could not give yesterday's states", () => {
    const all = sheets(over({ ...samplePlan(), bugStatesBefore: null }))
    expect(summaryOf(all).get("Bug changes")).toBe("Azure DevOps could not say what state each Bug was in yesterday, so the Since yesterday sheet has no Bug changes.")
    expect(records(sheet(all, "Since yesterday")).some(r => r.Change === "Bug state")).toBe(false)
    expect(summaryOf(sheets()).has("Bug changes")).toBe(false)
  })
})

describe("the lists", () => {
  it("gives each suite with the suites under it, the most failed first, linked into the project, and its requirement linked", () => {
    const rows = records(sheet(sheets(), "Suites"))
    expect(rows.map(r => r["Suite ID"])).toEqual([1, 3, 4, 2])
    expect(rows[0]).toMatchObject({ Suite: inProject("Checkout release", "_testPlans/execute?planId=41&suiteId=1"), Depth: 0, Requirement: null, Points: 14 })
    expect(rows[3]).toMatchObject({ Depth: 1, Requirement: item(7, "Requirement 7"), Passed: 3, Failed: 1, Points: 4, "Pass rate": { percent: 75 } })
    expect(rows[1]).toMatchObject({ Depth: 1, Passed: 3, Failed: 2, Blocked: 3, "Not run": 1, "Not applicable": 1, Points: 10 })
  })

  it("leaves the pass rate empty for a suite where no point applies", () => {
    const facts = samplePlan()
    const rows = records(sheet(sheets(over({ ...facts, points: facts.points.filter(p => p.suiteId !== 4) })), "Suites"))
    expect(rows.find(r => r["Suite ID"] === 4)).toMatchObject({ Points: 0, "Pass rate": null })
  })

  it("gives every case, failed, blocked, not run, passed, then not applicable, each in the plan's order, its title linked, with its worst outcome and its runs", () => {
    const o = over()
    const rows = records(sheet(sheets(o), "Cases"))
    expect(rows).toHaveLength(o.suites.reduce((n, s) => n + s.cases.length, 0))
    expect(rows.map(r => r["Case ID"])).toEqual([102, 103, 109, 104, 111, 105, 101, 107, 108, 110, 106])
    const card = rows.find(r => r["Case ID"] === 103)!
    expect(card).toMatchObject({ Case: item(103, "Pay by card"), "Suite ID": 3, Suite: inProject("Payment", "_testPlans/execute?planId=41&suiteId=3"), "Worst outcome": "Failed", Failed: 1, Blocked: 1 })
    expect(card["Runs counted"]).toBeGreaterThan(0)
    const notRun = rows.find(r => r["Case ID"] === 105)!
    expect(notRun).toMatchObject({ "Worst outcome": "Not run", "Runs passed": 0, "Runs counted": 0, "Run pass rate": null })
    const runs = rows.find(r => r["Case ID"] === 109)!
    expect(runs["Run pass rate"]).toEqual({ percent: Math.floor(((runs["Runs passed"] as number) * 100) / (runs["Runs counted"] as number)) })
  })

  it("gives the Bugs found, then those under test, then the work items outside the Bug category", () => {
    const facts = samplePlan()
    const o = over({ ...facts, others: [{ id: 401, type: "Defect", title: "Coupon field accepts letters", state: "Open", assignedTo: null, caseIds: [] }] })
    const rows = records(sheet(sheets(o), "Bugs"))
    expect(rows.map(r => r.Group)).toEqual([
      ...o.bugs.map(() => "Found by this plan"),
      ...o.underTest.map(() => "Under test"),
      "Outside the Bug category",
    ])
    expect(rows.map(r => r.ID)).toEqual([...o.bugs, ...o.underTest].map(r => r.bug.id).concat(401))
    const card = rows.find(r => r.ID === 201)!
    expect(card).toMatchObject({ Type: "Bug", Title: item(201, "Card payment declined for a valid card"), Severity: 2, State: "Resolved", "Assigned to": "Developer A", "Target date": { day: "2026-12-08" }, "Exit criteria": "Not met" })
    expect(card.Cases).toBe("Case 103, Case 109")
    expect(rows.find(r => r.ID === 204)).toMatchObject({ "Exit criteria": "Met", "Target date": null })
    expect(rows.find(r => r.ID === 205)).toMatchObject({ Severity: null, "Assigned to": null })
    expect(rows.find(r => r.ID === 208)).toMatchObject({ "Parent ID": { number: 303, url: item(303, "").url } })
    expect(rows.filter(r => r.Group === "Under test").every(r => r["Exit criteria"] === "Not counted")).toBe(true)
    expect(rows[rows.length - 1]).toMatchObject({ Type: "Defect", Title: item(401, "Coupon field accepts letters"), State: "Open", "Exit criteria": "Not counted", Cases: null })
  })

  it("gives each point that waits for a retest, with its Bugs by type and id", () => {
    const o = over()
    const rows = records(sheet(sheets(o), "Retest queue"))
    expect(rows).toHaveLength(o.retest.length)
    expect(rows.length).toBeGreaterThan(0)
    const r = o.retest[0]
    expect(rows[0]).toEqual({
      "Case ID": r.caseId, Case: item(r.caseId, r.title), Configuration: r.configuration, Outcome: "Failed",
      Bugs: r.bugs.map(b => `Bug ${b.id}`).join(", "), Tester: r.owner?.name ?? null,
    })
  })

  it("gives a row for each thing a blocked point waits on, a Bug's title linked or a note as written", () => {
    const o = over()
    const rows = records(sheet(sheets(o), "Blocked"))
    expect(rows).toHaveLength(o.blocked.reduce((n, b) => n + b.waitsOn.length, 0))
    expect(rows).toContainEqual(expect.objectContaining({ "Case ID": 104, "Waits on": "Bug", "Work item ID": 203, "Title or note": item(203, "Gift card service times out"), Owner: "Developer B" }))
    expect(rows).toContainEqual(expect.objectContaining({ "Case ID": 111, "Waits on": "Note", "Work item ID": null, "Title or note": "Waiting for a test voucher from the payments team" }))
  })

  it("gives each work item linked to the plan", () => {
    expect(records(sheet(sheets(), "Linked work items"))).toEqual([
      { ID: 301, Type: "Task", Title: item(301, "Load test data for gift cards"), State: "Active", "Assigned to": "Developer B" },
      { ID: 302, Type: "Task", Title: item(302, "Set up the Edge test machine"), State: "Closed", "Assigned to": "Tester B" },
      { ID: 303, Type: "User Story", Title: item(303, "Pay with a saved card"), State: "Active", "Assigned to": "Developer B" },
    ])
  })

  it("gives every change since yesterday, past the first the page shows", () => {
    const o = over()
    expect(o.outcomeChanges.length).toBeGreaterThan(0)
    const many = Array.from({ length: SINCE_SHOWN + 50 }, (_, i) => ({ ...o.outcomeChanges[0], pointId: 1000 + i }))
    const rows = records(sheet(sheets({ ...o, outcomeChanges: many }), "Since yesterday"))
    expect(rows.filter(r => r.Change === "Outcome")).toHaveLength(SINCE_SHOWN + 50)
    const c = o.outcomeChanges[0]
    expect(rows[0]).toMatchObject({ Change: "Outcome", ID: c.caseId, Title: item(c.caseId, c.title), Configuration: c.configuration, When: { time: c.at.slice(0, 16) } })
  })

  it("gives each Bug that changed state, and a new one as not filed yet", () => {
    const o = over()
    const rows = records(sheet(sheets(o), "Since yesterday")).filter(r => r.Change === "Bug state")
    expect(rows).toHaveLength(o.bugChanges!.length)
    for (const c of o.bugChanges!) {
      expect(rows).toContainEqual({ Change: "Bug state", ID: c.bug.id, Title: item(c.bug.id, c.bug.title), Configuration: null, Was: c.from ?? "Not filed yet", Now: c.to, When: null })
    }
  })

  it("gives each build linked into the project, each configuration by its whole name, and each day of the trend", () => {
    const o = over()
    const all = sheets(o)
    const builds = records(sheet(all, "Builds"))
    expect(builds).toHaveLength(o.builds.length)
    expect(builds[0].Build).toEqual(inProject(o.builds[0].build!.number, `_build/results?buildId=${o.builds[0].build!.id}`))
    expect(builds[0]["Latest result"]).toEqual({ time: o.builds[0].last.slice(0, 16) })
    expect(records(sheet(all, "Configurations")).map(r => r.Configuration)).toEqual(o.configurations.map(c => c.configuration))
    const trend = records(sheet(all, "Trend"))
    expect(trend).toHaveLength(o.facts.trend!.length)
    expect(trend[trend.length - 1]).toEqual({ Day: { day: "2026-12-03" }, Passed: 6, Failed: 3, Blocked: 3, "Not run": 1, "Not applicable": 1, Points: 14, "Pass rate": { percent: 46 } })
  })

  it("names a build the results have none for", () => {
    const facts = samplePlan()
    const o = over({ ...facts, results: facts.results.map(r => (r.runId === 1 ? { ...r, build: null } : r)) })
    expect(records(sheet(sheets(o), "Builds")).map(r => r.Build)).toContain("No build")
  })

  it("gives each sign-off, whether it stands, who changed it later, and never an account's sign-in name", () => {
    const facts = samplePlan()
    const base = facts.signoffs[0]
    const signoffs = [
      { ...base, id: 1, byId: "a1", byLogin: "signer@example.test", replaced: { id: 2, at: "2026-12-02T18:00:00.000Z" } },
      { ...base, id: 2, byId: "a1", byLogin: "signer@example.test", review: undefined, withdrawn: { id: 3, at: "2026-12-02T19:30:00.000Z", reason: "Signed\r\nin error" }, changed: { deleted: false, by: "Admin C", at: "2026-12-02T20:00:00.000Z" } },
      { ...base, id: 4, verdict: "go" as const, decision: "go" as const, criteria: { unmet: 0, of: 5 }, changed: { deleted: true, by: "", at: "2026-12-02T21:00:00.000Z" } },
    ]
    const all = sheets(over({ ...facts, signoffs }))
    const rows = records(sheet(all, "Sign-offs"))
    expect(rows[0]).toEqual({
      Name: "Reviewer A", Role: "Product owner", When: { time: "2026-12-02T17:00" }, Decision: "No go", "Exit criteria": "Not met", "Exit criteria not met": 5, "Pass rate": { percent: 38 },
      Passed: 5, Failed: 2, Blocked: 2, "Not run": 4, "Not applicable": 1, "Waiting for review": 2, Note: "Waiting on the card payment fix.",
      Status: "Replaced", "Status since": { time: "2026-12-02T18:00" }, Reason: null, "Changed later": null, "Changed by": null, "Changed at": null,
    })
    expect(rows[1]).toMatchObject({ "Waiting for review": null, Status: "Withdrawn", "Status since": { time: "2026-12-02T19:30" }, Reason: "Signed\r\nin error", "Changed later": "Edited", "Changed by": "Admin C", "Changed at": { time: "2026-12-02T20:00" } })
    expect(rows[2]).toMatchObject({ Decision: "Go", "Exit criteria": "Met", "Exit criteria not met": 0, Status: "Stands", "Changed later": "Deleted from the Discussion", "Changed by": null })
    expect(allText(all)).not.toContain("signer@example.test")
  })
})

describe("text from Azure DevOps", () => {
  it("goes in exactly as given, even text that looks like a formula or has runs of returns", () => {
    const facts = samplePlan()
    const odd = '=HYPERLINK("https://example.test")\r\r\n  two  spaces  '
    const o = over({
      ...facts,
      plan: { ...facts.plan, name: odd },
      tasks: [{ ...facts.tasks[0], title: odd, state: " Active ", type: "+Task" }],
    })
    const all = sheets(o)
    expect(summaryOf(all).get("Plan")).toEqual(inProject(odd, "_testPlans/execute?planId=41"))
    expect(records(sheet(all, "Linked work items"))[0]).toMatchObject({ Title: item(301, odd), State: " Active ", Type: "+Task" })
    expect(() => workbook(all, { title: odd, created: new Date(0) })).not.toThrow()
  })

  it("keeps a day or time Excel cannot hold as the text Azure DevOps gave, so the export never fails on it", () => {
    const facts = samplePlan()
    const o = over({
      ...facts,
      plan: { ...facts.plan, startDate: "0001-01-01" },
      bugs: facts.bugs.map(b => (b.id === 201 ? { ...b, targetDate: "2026-02-30" } : b)),
      signoffs: [{ ...facts.signoffs[0], at: "not a time" }],
    })
    const all = sheets(o)
    expect(summaryOf(all).get("Start date")).toBe("0001-01-01")
    expect(records(sheet(all, "Bugs")).find(r => r.ID === 201)!["Target date"]).toBe("2026-02-30")
    expect(records(sheet(all, "Sign-offs"))[0].When).toBe("not a time")
    expect(() => workbook(all, { title: "Checkout release", created: new Date(0) })).not.toThrow()
  })
})
