// The Word report (src/report.ts): the cover, the verdict and what is needed first, then each section the
// page shows in its order, every row of each list the page shortens, only the cases not yet passed, the
// empty words of each section, and text from Azure DevOps kept apart from the report's own words,
// exactly as given. Every plan, person and work item here is invented.

import { describe, expect, it } from "vitest"

import { wordDocument, type Block, type DocCell, type DocTable } from "../src/docx"
import { DEFAULT_SETTINGS, defaultsFor, UNTESTED_RULE, type PlanSettings } from "../src/gonogo"
import { worstOf, type Bug, type Person } from "../src/model"
import { overview, type Overview, type PlanFacts } from "../src/overview"
import { reportOf, type Report } from "../src/report"
import { PATHS, SECTIONS, SINCE_SHOWN, type PageView } from "../src/render"
import { SAMPLE_SINCE, SAMPLE_TODAY, samplePlan } from "../src/sample"
import { dayWords, OUTCOME_WORDS, timeWords, unbroken, zonedDayWords } from "../src/words"
import { entry, unzip } from "./unzip"
import { expectWellFormed } from "./xml"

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

const over = (facts: PlanFacts = samplePlan(), withheld: string | null = null, settings: PlanSettings = DEFAULT_SETTINGS): Overview =>
  overview(facts, settings, SAMPLE_SINCE, withheld)

const report = (o: Overview = over(), view: Partial<PageView> = {}, exporter = "Reviewer B"): Report => reportOf(o, { ...VIEW, ...view }, VERSION, exporter)

const V = (verbatim: string, url?: string) => (url === undefined ? { verbatim } : { verbatim, url })
const item = (id: number, title: string) => V(title, `${PROJECT}_workitems/edit/${id}`)
const time = (iso: string) => unbroken(timeWords(iso, "en-US", "UTC"))

// The blocks under a heading, up to the next heading of the same level or higher.
function under(blocks: readonly Block[], level: 1 | 2 | 3, title: string): Block[] {
  const start = blocks.findIndex(b => "heading" in b && b.heading === level && b.text === title)
  if (start < 0) throw new Error(`No heading ${level} reads ${title}.`)
  const end = blocks.findIndex((b, i) => i > start && "heading" in b && b.heading <= level)
  return blocks.slice(start + 1, end < 0 ? undefined : end)
}

const section = (r: Report, title: string) => under(r.blocks, 1, title)

const headings = (blocks: readonly Block[], level: 1 | 2 | 3) =>
  blocks.flatMap(b => ("heading" in b && b.heading === level ? [b.text] : []))

const tables = (blocks: readonly Block[]): DocTable[] => blocks.flatMap(b => ("table" in b ? [b.table] : []))

// The one table whose headings start with those given.
function tableOf(blocks: readonly Block[], ...columns: string[]): DocTable {
  const found = tables(blocks).filter(t => columns.every((c, i) => t.columns[i] === c))
  if (found.length !== 1) throw new Error(`${found.length} tables start with ${columns.join(", ")}.`)
  return found[0]
}

// A table's rows as records by heading, so a test reads a cell by its column's name.
const records = (t: DocTable) => t.rows.map(row => Object.fromEntries(t.columns.map((c, i) => [c, row[i] ?? null])))

// Each paragraph's words, run by run joined.
const paragraphs = (blocks: readonly Block[]) =>
  blocks.flatMap(b => ("paragraph" in b ? [typeof b.paragraph === "string" ? b.paragraph : b.paragraph.map(p => (typeof p === "string" ? p : p.text)).join("")] : []))

// Every piece of the report's own words, and every piece of text from Azure DevOps, cover included.
function texts(r: Report): { own: string[]; verbatim: string[] } {
  const own: string[] = [r.cover.title, r.cover.subtitle, r.title, r.header]
  const verbatim: string[] = []
  const cell = (c: DocCell) => {
    if (c === null || typeof c === "number" || (typeof c === "object" && "percent" in c)) return
    if (typeof c === "string") own.push(c)
    else if ("verbatim" in c) verbatim.push(c.verbatim)
    else own.push(c.text)
  }
  for (const [label, value] of r.cover.fields) {
    own.push(label)
    cell(value)
  }
  for (const b of r.blocks) {
    if ("heading" in b) own.push(b.text)
    else if ("paragraph" in b) own.push(...paragraphs([b]))
    else if ("verbatim" in b) verbatim.push(b.verbatim)
    else {
      own.push(...b.table.columns)
      b.table.rows.flat().forEach(cell)
    }
  }
  return { own, verbatim }
}

// The sample with every piece of text from Azure DevOps marked at both ends, and a work item of each kind
// the sample lacks: a Bug of another type, one under test that a failing case tests, a work item outside
// the Bug category, one the page could not read, an outcome with a name of its own and a withdrawn sign-off.
const m = (text: string) => `~${text}~`
function marked(): { facts: PlanFacts; settings: PlanSettings; view: Partial<PageView>; exporter: string } {
  const facts = samplePlan()
  const person = (p: Person | null) => p && { name: m(p.name) }
  const bug = (b: Bug): Bug => ({ ...b, type: m(b.type ?? "Bug"), title: m(b.title), state: m(b.state), assignedTo: person(b.assignedTo) })
  const named = (pointId: number) => (pointId === 3 ? { outcomeName: m("Inconclusive") } : {})
  const signoff = facts.signoffs[0]
  return {
    facts: {
      ...facts,
      plan: { ...facts.plan, name: m(facts.plan.name), iteration: m(facts.plan.iteration), owner: person(facts.plan.owner) },
      suites: facts.suites.map(s => ({ ...s, name: m(s.name) })),
      points: facts.points.map(p => ({ ...p, caseTitle: m(p.caseTitle), configuration: m(p.configuration), tester: person(p.tester), ...named(p.id) })),
      results: facts.results.map(r => ({
        ...r,
        configuration: m(r.configuration),
        comment: r.comment && m(r.comment),
        build: r.build && { ...r.build, number: m(r.build.number) },
        ...(r.runId === 3 ? named(r.pointId ?? 0) : {}),
      })),
      bugs: facts.bugs.map(bug),
      underTest: facts.underTest.map(bug),
      testLinks: new Map([[206, [103]]]),
      bugStatesBefore: new Map([...facts.bugStatesBefore!].map(([id, state]) => [id, m(state)])),
      tasks: facts.tasks.map(t => ({ ...t, type: m(t.type), title: m(t.title), state: m(t.state), assignedTo: person(t.assignedTo) })),
      others: [{ id: 401, type: m("Defect"), title: m("Coupon field accepts letters"), state: m("Active"), assignedTo: { name: m("Developer C") }, caseIds: [105] }],
      unread: [999],
      signoffs: [
        { ...signoff, name: m(signoff.name), role: m(signoff.role), note: m(signoff.note), byLogin: "signer@example.test", replaced: { id: 2, at: "2026-12-02T18:00:00.000Z" } },
        {
          ...signoff, name: m(signoff.name), role: m(signoff.role), note: m(""), byLogin: "signer@example.test",
          withdrawn: { id: 3, at: "2026-12-02T19:30:00.000Z", reason: m("Signed\r\nin error") },
          changed: { deleted: false, by: m("Admin C"), at: "2026-12-02T20:00:00.000Z" },
        },
      ],
    },
    settings: defaultsFor(m("Resolved")),
    view: { project: m("Store"), organization: m("Example Org"), retestDefault: { by: m("Admin C"), at: "2026-12-01T09:00:00.000Z" } },
    exporter: m("Reviewer B"),
  }
}

const markedReport = () => {
  const x = marked()
  return report(over(x.facts, null, x.settings), x.view, x.exporter)
}

const ALL_H1 = ["Go/no-go", "What is needed", ...SECTIONS.filter(s => s.id !== "rounds").map(s => s.title)]

describe("the cover and header", () => {
  it("names the plan, its project and organization, who exported it, when the page read it and the version", () => {
    const r = report()
    expect(r.cover.title).toBe("Test plan report")
    expect(r.cover.subtitle).toBe("Plan 41")
    expect(r.cover.fields).toEqual([
      ["Plan", V("Checkout release", `${PROJECT}${PATHS.plan(41)}`)],
      ["Plan ID", 41],
      ["Project", V("Store")],
      ["Organization", V("Example Org")],
      ["Iteration", V("Store\\Release 4")],
      ["Owner", V("Tester A")],
      ["Exported by", V("Reviewer B")],
      ["As of", time("2026-12-03T14:05:09.000Z")],
      ["Extension version", VERSION],
    ])
    expect(r.header).toBe("Test plan report for plan 41")
    expect(r.title).toBe("Test plan report for plan 41")
  })

  it("says what it does not know, and names the plan with no link when the page has no project address", () => {
    const facts = samplePlan()
    const r = report(over({ ...facts, plan: { ...facts.plan, iteration: " ", owner: null } }), {
      projectUrl: undefined, project: undefined, organization: "", readAt: undefined,
    }, "")
    expect(Object.fromEntries(r.cover.fields)).toEqual({
      Plan: V("Checkout release"), "Plan ID": 41, Project: "Not known", Organization: "Not known", Iteration: "No iteration",
      Owner: "No owner", "Exported by": "Not known", "As of": "Not known", "Extension version": VERSION,
    })
  })
})

describe("the order of the report", () => {
  it("gives the verdict and what is needed first, then each section the page shows, in its order", () => {
    expect(headings(report().blocks, 1)).toEqual(ALL_H1)
  })

  it("leaves out builds and configurations when every result is in one build and every point on one configuration", () => {
    const facts = samplePlan()
    const o = over({ ...facts, points: facts.points.filter(p => p.configuration === "Chrome"), results: facts.results.filter(r => r.runId === 3 && r.configuration === "Chrome") })
    expect(o.builds).toHaveLength(1)
    expect(headings(report(o).blocks, 1)).toEqual(ALL_H1.filter(h => h !== "Builds and configurations"))
  })

  it("leaves out the plan's description", () => {
    const { own, verbatim } = texts(report())
    expect([...own, ...verbatim].join("\n")).not.toContain("Shoppers can pay")
  })
})

describe("the verdict", () => {
  it("opens with the verdict in bold, the plan's dates and the pass line, then each exit criterion, the unmet first", () => {
    const o = over()
    const blocks = section(report(o), "Go/no-go")
    expect(blocks[0]).toEqual({ paragraph: [{ text: "No go.", bold: true }] })
    expect(paragraphs(blocks)[1]).toBe(`Reviewer A decided No go on ${time("2026-12-02T17:00:00.000Z")}.`)
    expect(paragraphs(blocks).slice(2, 4)).toEqual([
      "Mon 11/23 to Fri 12/11 UTC, 8 days left.",
      "6 of 13 applicable points pass (46%). Points: 6 passed, 3 failed, 3 blocked, 1 not run, 1 not applicable.",
    ])
    const criteria = tableOf(blocks, "Result", "Exit criterion", "What the plan shows")
    const unmet = o.gonogo.criteria.filter(c => !c.met)
    const met = o.gonogo.criteria.filter(c => c.met)
    expect(unmet.length).toBeGreaterThan(0)
    expect(criteria.rows).toEqual([...unmet.map(c => ["Not met", c.rule, c.actual]), ...met.map(c => ["Met", c.rule, c.actual])])
  })

  it("puts a plan with no point that applies first among the criteria", () => {
    const facts = samplePlan()
    const o = over({ ...facts, points: facts.points.map(p => ({ ...p, outcome: "notApplicable" as const })) })
    const criteria = tableOf(section(report(o), "Go/no-go"), "Result", "Exit criterion", "What the plan shows")
    expect(criteria.rows[0]).toEqual(["Not met", UNTESTED_RULE, "Every point of the plan is not applicable."])
  })

  it("says why there is no verdict in place of the criteria when the page cannot read them", () => {
    const blocks = section(report(over(samplePlan(), WHY)), "Go/no-go")
    expect(blocks[0]).toEqual({ paragraph: [{ text: "No verdict.", bold: true }] })
    expect(paragraphs(blocks)).toContain(WHY)
    expect(tables(blocks).some(t => t.columns.includes("Exit criterion"))).toBe(false)
  })

  it("lists every outcome waiting for review, and gives the Bugs the verdict leaves out and the work items it could not read", () => {
    const blocks = section(markedReport(), "Go/no-go")
    const said = paragraphs(blocks).join("\n")
    expect(said).toContain("A result leaves this count when its comment says who decided it.")
    expect(said).toContain("The page could not read work item 999, which this plan names, so the verdict may leave out a Bug.")
    expect(said).toContain("1 Bug would not meet the exit criteria and is tested by a case that fails, but no result of this plan is associated with it, so the verdict leaves it out.")
    expect(records(tableOf(blocks, "ID", "Bug", "Severity", "State"))).toEqual([
      { ID: 206, Bug: item(206, m("Gift card balance rounds down")), Severity: 2, State: V(m("Resolved")) },
    ])
    const waiting = tableOf(blocks, "Case ID", "Case", "Configuration", "Outcome")
    expect(waiting.rows.length).toBeGreaterThan(0)
  })
})

describe("what is needed", () => {
  it("lists each Bug that does not meet the exit criteria, and says how many points are blocked and wait for a retest", () => {
    const o = over()
    const blocks = section(report(o), "What is needed")
    expect(headings(blocks, 2)).toEqual(["Bugs that do not meet the exit criteria", "Blocked cases", "Retest queue"])
    const holding = records(tableOf(blocks, "ID", "Bug", "Severity", "State", "Assigned to", "Target date", "Cases failed or blocked"))
    expect(holding.map(r => r.ID)).toEqual(o.holding.map(r => r.bug.id))
    expect(holding.map(r => r.ID)).toEqual([203, 208, 205, 201])
    expect(holding[3]).toEqual({
      ID: 201, Bug: item(201, "Card payment declined for a valid card"), Severity: 2, State: V("Resolved"),
      "Assigned to": V("Developer A"), "Target date": unbroken(zonedDayWords("2026-12-08", "en-US", "UTC")), "Cases failed or blocked": o.holding[3].held,
    })
    expect(paragraphs(under(blocks, 2, "Blocked cases"))).toEqual([`${o.blocked.length} points are blocked, and the Blocked section says what each waits on.`])
    expect(paragraphs(under(blocks, 2, "Retest queue"))).toEqual([`${o.retest.length} points wait for a retest, and the Retest queue section lists them.`])
  })
})

describe("the sections", () => {
  it("gives each suite, then only the cases not yet passed, by suite, failed, blocked, then not run, each suite under its own heading", () => {
    const o = over()
    const blocks = section(report(o), "Outcomes")
    const suites = records(tableOf(blocks, "Suite", "Level"))
    expect(suites.map(s => s.Suite)).toEqual(o.suites.map(s => V(s.name, `${PROJECT}${PATHS.suite(41, s.id)}`)))
    expect(suites.map(s => s.Level)).toEqual([1, 2, 3, 2])
    expect(suites[3].Requirement).toEqual({ text: "Requirement 7", url: `${PROJECT}_workitems/edit/7` })
    const cases = under(blocks, 2, "Cases not yet passed")
    expect(paragraphs(cases).join(" ")).toContain("The workbook lists every case.")
    const rank = ["failed", "blocked", "notRun"]
    const open = o.suites.map(s => ({ s, ids: s.cases.filter(k => rank.includes(worstOf(k.counts))).sort((a, b) => rank.indexOf(worstOf(a.counts)) - rank.indexOf(worstOf(b.counts))).map(k => k.caseId) })).filter(x => x.ids.length)
    expect(headings(cases, 3)).toEqual(open.map(x => `Suite ${x.s.id}`))
    for (const { s, ids } of open) {
      const part = under(cases, 3, `Suite ${s.id}`)
      expect(part[0]).toEqual(V(s.name, `${PROJECT}${PATHS.suite(41, s.id)}`))
      expect(tableOf(part, "Case ID").rows.map(row => row[0])).toEqual(ids)
    }
    expect(open.flatMap(x => x.ids)).toEqual([103, 104, 111, 105, 109, 102])
    const payment = records(tableOf(under(cases, 3, "Suite 3"), "Case ID"))
    expect(payment[0]).toEqual({ "Case ID": 103, Case: item(103, "Pay by card"), "Worst outcome": "Failed", Passed: 0, Failed: 1, Blocked: 1, "Not run": 0, "Not applicable": 0, Runs: unbroken("0 of 3 runs passed") })
  })

  it("gives the trend as a table of days, with the forecast", () => {
    const o = over()
    const blocks = section(report(o), "Trend")
    expect(paragraphs(blocks)[0]).toMatch(/^At the pace of the last 7 days, .* Analytics counts each day in the organization's time zone\.$/)
    const days = records(tableOf(blocks, "Day"))
    expect(days).toHaveLength(o.facts.trend!.length)
    expect(days[days.length - 1]).toEqual({ Day: unbroken(dayWords("2026-12-03")), Passed: 6, Failed: 3, Blocked: 3, "Not run": 1, "Not applicable": 1, Points: 14, "Pass rate": { percent: 46 } })
  })

  it("gives the Bugs found, those under test and the work items outside the Bug category", () => {
    const x = marked()
    const o = over(x.facts, null, x.settings)
    const blocks = section(report(o, x.view, x.exporter), "Bugs")
    expect(headings(blocks, 2)).toEqual(["Found by this plan", "Under test", "Outside the Bug category"])
    const found = records(tableOf(under(blocks, 2, "Found by this plan"), "ID"))
    expect(found.map(r => r.ID)).toEqual(o.bugs.map(r => r.bug.id))
    expect(found.map(r => r.ID)).toEqual([203, 202, 208, 205, 201, 204])
    expect(paragraphs(under(blocks, 2, "Found by this plan"))[0]).toMatch(/^A test of this plan found each Bug below, and the open ones come first, then those ready for retest, then the Closed ones, each by priority and then by the most cases failed or blocked\. /)
    expect(found.find(r => r.ID === 201)).toMatchObject({ Bug: item(201, m("Card payment declined for a valid card")), Type: V(m("Bug")), State: V(m("Resolved")), "Exit criteria": "Not met" })
    expect(found.find(r => r.ID === 208)).toMatchObject({ "Parent ID": { text: "303", url: `${PROJECT}_workitems/edit/303` } })
    expect(records(tableOf(under(blocks, 2, "Under test"), "ID")).map(r => r.ID)).toEqual(o.underTest.map(r => r.bug.id))
    expect(records(tableOf(under(blocks, 2, "Outside the Bug category"), "ID"))).toEqual([
      { ID: 401, "Work item": item(401, m("Coupon field accepts letters")), Type: V(m("Defect")), State: V(m("Active")), "Assigned to": V(m("Developer C")), "Case IDs": "105" },
    ])
  })

  it("puts the ready-for-retest state and who set the retest default each in a paragraph of its own", () => {
    const blocks = section(report(over(), { retestDefault: { by: "Admin C", at: "2026-12-01T09:00:00.000Z" } }), "Retest queue")
    const at = blocks.findIndex(b => "verbatim" in b && b.verbatim === "Resolved")
    expect(paragraphs([blocks[at - 1]])).toEqual(["A Bug is ready for a retest in this state:"])
    const by = blocks.findIndex(b => "verbatim" in b && b.verbatim === "Admin C")
    expect(paragraphs([blocks[by - 1]])[0]).toBe(`The plan has no exit criteria of its own, so the state is the project's retest default. It was set on ${time("2026-12-01T09:00:00.000Z")} by this person:`)
    const rows = records(tableOf(blocks, "Case ID", "Case", "Configuration", "Outcome", "Bug IDs", "Tester"))
    expect(rows).toContainEqual({ "Case ID": 103, Case: item(103, "Pay by card"), Configuration: V("Chrome"), Outcome: "Failed", "Bug IDs": "201", Tester: V("Tester A") })
  })

  it("says why the retest queue stays empty when the project has no state of that name", () => {
    const o = over({ ...samplePlan(), bugStates: ["New", "Active", "Closed"] }, null, defaultsFor("Ready"))
    const r = report(o)
    expect(paragraphs(section(r, "Retest queue"))).toContain("The project's Bug types have no state with that name, so the retest queue stays empty until the exit criteria name one they have.")
    expect(paragraphs(under(section(r, "What is needed"), 2, "Retest queue"))).toEqual(["The retest queue stays empty whatever the Bugs do, and the Retest queue section says why."])
  })

  it("gives a row for each thing a blocked point waits on", () => {
    const o = over()
    const rows = records(tableOf(section(report(o), "Blocked"), "Case ID", "Case", "Configuration", "Waits on"))
    expect(rows).toHaveLength(o.blocked.reduce((n, b) => n + Math.max(1, b.waitsOn.length), 0))
    expect(rows).toContainEqual({ "Case ID": 111, Case: item(111, "Pay with a voucher"), Configuration: V("Chrome"), "Waits on": "Note", ID: null, "Title or note": V("Waiting for a test voucher from the payments team"), Owner: V("Tester A") })
    expect(rows).toContainEqual({ "Case ID": 104, Case: item(104, "Apply a gift card"), Configuration: V("Chrome"), "Waits on": "Bug", ID: 203, "Title or note": item(203, "Gift card service times out"), Owner: V("Developer B") })
  })

  it("gives each linked work item, its type in the table and not in the words", () => {
    const blocks = section(report(), "Linked work items")
    expect(paragraphs(blocks)).toEqual(["3 work items are linked to the test plan."])
    expect(records(tableOf(blocks, "ID", "Work item", "Type", "State", "Assigned to"))[2]).toEqual({
      ID: 303, "Work item": item(303, "Pay with a saved card"), Type: V("User Story"), State: V("Active"), "Assigned to": V("Developer B"),
    })
  })

  it("gives every change since yesterday, past the first the page shows, each time linked to its result", () => {
    const o = over()
    const many = Array.from({ length: SINCE_SHOWN + 50 }, (_, i) => ({ ...o.outcomeChanges[0], pointId: 1000 + i }))
    const blocks = section(report({ ...o, outcomeChanges: many }), "Since yesterday")
    expect(headings(blocks, 2)).toEqual(["Outcomes that changed", "Bugs that changed state"])
    const rows = records(tableOf(blocks, "Case ID", "Case", "Configuration", "Was", "Now", "When"))
    expect(rows).toHaveLength(SINCE_SHOWN + 50)
    const c = o.outcomeChanges[0]
    expect(rows[0]).toEqual({
      "Case ID": c.caseId, Case: item(c.caseId, c.title), Configuration: V(c.configuration), Was: OUTCOME_WORDS[c.from], Now: OUTCOME_WORDS[c.to],
      When: { text: time(c.at), url: `${PROJECT}${PATHS.result(c.runId, c.resultId)}` },
    })
    const bugs = records(tableOf(blocks, "ID", "Bug", "Was", "Now"))
    expect(bugs).toHaveLength(o.bugChanges!.length)
    for (const x of o.bugChanges!) expect(bugs).toContainEqual({ ID: x.bug.id, Bug: item(x.bug.id, x.bug.title), Was: x.from === null ? "Not filed yet" : V(x.from), Now: V(x.to) })
  })

  it("gives each build and configuration, and a single configuration by its whole name in a paragraph of its own", () => {
    const o = over()
    const blocks = section(report(o), "Builds and configurations")
    const builds = records(tableOf(blocks, "Build"))
    expect(builds.map(b => b.Build)).toEqual(o.builds.map(b => V(b.build!.number, `${PROJECT}${PATHS.build(b.build!.id)}`)))
    expect(records(tableOf(blocks, "Configuration")).map(x => x.Configuration)).toEqual([V("Chrome"), V("Edge")])
    const facts = samplePlan()
    const one = section(report(over({ ...facts, points: facts.points.filter(p => p.configuration === "Chrome"), results: facts.results.filter(r => r.configuration === "Chrome") })), "Builds and configurations")
    const at = one.findIndex(b => "verbatim" in b && b.verbatim === "Chrome")
    expect(paragraphs([one[at - 1]])).toEqual(["Every point runs on one configuration:"])
  })

  it("gives each sign-off, its withdrawal and later change, and never an account's sign-in name", () => {
    const r = markedReport()
    const blocks = section(r, "Sign-off")
    const signoffs = records(tableOf(blocks, "Name", "Role", "When", "Decision", "Exit criteria", "Passing"))
    expect(signoffs[0]).toEqual({
      Name: V(m("Reviewer A")), Role: V(m("Product owner")), When: time("2026-12-02T17:00:00.000Z"), Decision: "No go", "Exit criteria": "5 of 5 not met", Passing: "38%",
      "Waiting for review": 2, Note: V(m("Waiting on the card payment fix.")), Status: `Replaced ${time("2026-12-02T18:00:00.000Z")}`,
    })
    expect(signoffs[1].Status).toBe(`Withdrawn ${time("2026-12-02T19:30:00.000Z")}`)
    expect(records(tableOf(blocks, "Name", "Signed", "Withdrawn", "Reason"))).toEqual([
      { Name: V(m("Reviewer A")), Signed: time("2026-12-02T17:00:00.000Z"), Withdrawn: time("2026-12-02T19:30:00.000Z"), Reason: V(m("Signed\r\nin error")) },
    ])
    expect(records(tableOf(blocks, "Name", "Signed", "Change", "Changed by", "Changed at"))).toEqual([
      { Name: V(m("Reviewer A")), Signed: time("2026-12-02T17:00:00.000Z"), Change: "Edited", "Changed by": V(m("Admin C")), "Changed at": time("2026-12-02T20:00:00.000Z") },
    ])
    const { own, verbatim } = texts(r)
    expect([...own, ...verbatim].join("\n")).not.toContain("signer@example.test")
  })

  it("gives the empty words of each section the plan leaves empty", () => {
    const facts = samplePlan()
    const o = over({
      ...facts, suites: [], points: facts.points.map(p => ({ ...p, outcome: "notRun" as const })), results: [], bugs: [], underTest: [],
      tasks: [], signoffs: [], trend: null, bugStatesBefore: null,
    })
    const said = paragraphs(report(o).blocks)
    for (const words of [
      "No Bug fails the exit criteria.", "No case is blocked.", "No case waits for a retest.", "The plan has no suites yet.",
      "Analytics could not be read, so the trend is not shown.", "No test of this plan has found a Bug.", "No case tests a Bug that this plan did not find.",
      "No work item is linked to the test plan.", "No point's outcome changed.",
      "Azure DevOps could not say what state each Bug was in yesterday, so Bug changes are not shown.", "No result is recorded yet.",
      "No one has signed off on this plan yet.",
    ]) expect(said).toContain(words)
    expect(paragraphs(section(report(over({ ...samplePlan(), trend: [] })), "Trend"))).toEqual(["Analytics has no daily snapshot of this plan yet."])
  })
})

describe("text from Azure DevOps", () => {
  it("is verbatim, each piece exactly as given, and never inside the report's own words", () => {
    const { own, verbatim } = texts(markedReport())
    expect(own.filter(t => t.includes("~"))).toEqual([])
    expect(verbatim.filter(t => !/^~[^~]*~$/.test(t))).toEqual([])
    for (const t of [
      "Checkout release", "Store\\Release 4", "Tester A", "Store", "Example Org", "Reviewer B", "Pay by card", "Chrome", "4.2.3", "Inconclusive",
      "Card payment declined for a valid card", "Resolved", "Developer A", "Load test data for gift cards", "User Story", "Admin C", "Signed\r\nin error",
    ]) expect(verbatim, t).toContain(m(t))
  })

  it("goes in exactly as given, even with runs of spaces and returns", () => {
    const facts = samplePlan()
    const odd = "  two  spaces \r\r\n end "
    const r = report(over({ ...facts, plan: { ...facts.plan, name: odd } }))
    expect(r.cover.fields[0]).toEqual(["Plan", V(odd, `${PROJECT}${PATHS.plan(41)}`)])
  })
})

describe("times, days and run counts", () => {
  it("hold together, so a line of the report breaks inside one only after its comma", () => {
    const r = report()
    expect(Object.fromEntries(r.cover.fields)["As of"]).toBe("Thu\u00a012/3, 2:05\u00a0PM\u00a0UTC")
    expect(records(tableOf(section(r, "What is needed"), "ID")).find(b => b.ID === 201)?.["Target date"]).toBe("Tue\u00a012/8\u00a0UTC")
    expect(records(tableOf(section(r, "Trend"), "Day")).slice(-1)[0].Day).toBe("Thu\u00a012/3")
    expect(paragraphs(section(r, "Trend"))[0]).toMatch(/ pass by (Mon|Tue|Wed|Thu|Fri|Sat|Sun)\u00a0\d+\/\d+\u00a0UTC\. /)
  })

  it("hold together in every cell that gives one, past the word that names what happened then", () => {
    const r = markedReport()
    const cells = [...r.cover.fields.map(([, value]) => value), ...tables(r.blocks).flatMap(t => t.rows.flat())]
    const words = cells.flatMap(c => (typeof c === "string" ? [c] : c !== null && typeof c === "object" && "text" in c ? [c.text] : []))
    const timed = words.filter(w => /\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b|\bpassed$/.test(w))
    expect(timed.length).toBeGreaterThan(10)
    for (const w of timed) expect(w.replace(/^(Withdrawn|Replaced) /, "")).not.toMatch(/[^,] /)
  })

  it("never change text from Azure DevOps", () => {
    for (const v of texts(markedReport()).verbatim) expect(v).not.toContain("\u00a0")
  })
})

describe("the report's own words", () => {
  it("open each table with a complete sentence", () => {
    const own = [report(), markedReport(), report(over(samplePlan(), WHY))].flatMap(r => paragraphs(r.blocks))
    for (const sentence of [
      "Each exit criterion sits beside what the plan shows, and the unmet ones come first.",
      "Each suite counts its own points and those of the suites under it.",
      "Each suite lists its cases whose worst outcome is failed, blocked or not run.",
      "A test of this plan found each Bug below, and the open ones come first, then those ready for retest, then the Closed ones, each by priority and then by the most cases failed or blocked.",
      "The cases test or relate to each Bug below, such as a fix delivered as a Bug or a defect found in use.",
      "A result of this plan names each work item below, but its type is not one of the project's Bug types, such as a custom defect type.",
      "Each case below failed or was blocked, and its Bug is in the state that is ready for a retest.",
      "Each blocked point below shows what it waits on: the Bugs its latest result links, or else the first sentence of that result's comment.",
      "This section covers the 24 hours since ",
      "Each build counts the latest result of each point run in it, and the build with the latest result comes first.",
      "Each row names who signed off on the plan, what they decided, and the exit criteria and pass rate at the time.",
    ]) expect(own.filter(p => p.includes(sentence)), sentence).not.toEqual([])
  })

  it("have no em or en dash and no contraction", () => {
    for (const r of [report(), markedReport(), report(over(samplePlan(), WHY))]) {
      const own = texts(r).own
      expect(own.filter(t => /[\u2013\u2014]/.test(t))).toEqual([])
      expect(own.filter(t => /n't\b|'(re|ll|ve|d|m)\b|\b(it|that|there|what|who)'s\b/i.test(t))).toEqual([])
    }
  })
})

describe("the Word document", () => {
  it("is well formed for the sample and for a plan with every kind of work item", () => {
    for (const r of [report(), markedReport()]) {
      const files = unzip(wordDocument(r.cover, r.blocks, { title: r.title, header: r.header, created: new Date(0) }))
      const xml = entry(files, "word/document.xml")
      expectWellFormed(xml, "word/document.xml")
      expect(xml).toContain("Gift card service times out")
    }
  })
})
