// The sheets of the Excel workbook the page exports, one for each table the page shows, from the
// overview it last drew. Text from Azure DevOps goes in exactly as given, each id stays a number and
// each title links to its work item. The document toolkit reads the sheet names and headings, so the
// layout number changes whenever they do. Pure: no SDK, no DOM, no clock.

import { UNTESTED_RULE } from "./gonogo"
import { byWorst, inPlanOrder, passPercent, suiteTotals, worstOf, type Counts, type Person } from "./model"
import type { BugRow, WaitsOn } from "./needs"
import type { Overview } from "./overview"
import type { TrendDay } from "./trend"
import { decidedWords, PATHS, type PageView } from "./render"
import { DECISION_WORDS, OUTCOME_WORDS, wallClock } from "./words"
import { isExcelDay, type Cell, type Column, type Sheet } from "./xlsx"

export const LAYOUT = 3

const COUNT_HEADINGS = ["Passed", "Failed", "Blocked", "Not run", "Not applicable"]

interface Context {
  o: Overview
  v: PageView
  // The viewer's time zone, by its IANA name.
  zone: string
}

const columns = (...headings: string[]): Column[] => headings.map(heading => ({ heading }))

const counts = (c: Counts): Cell[] => [c.passed, c.failed, c.blocked, c.notRun, c.notApplicable]

// The pass rate of the points that apply, rounded down as the page shows it, or empty when none applies.
const rate = (c: Counts): Cell => (c.total > c.notApplicable ? { percent: passPercent(c) } : null)

const name = (person: Person | null): Cell => (person ? person.name : null)

// A day as an Excel date, or the text Azure DevOps gave when Excel cannot hold it.
const day = (ymd: string | null): Cell => (ymd === null ? null : isExcelDay(ymd) ? { day: ymd } : ymd)

// A time as an Excel date and time on the viewer's clock, or the text given when it cannot be read.
function time(c: Context, iso: string | undefined): Cell {
  if (iso === undefined) return null
  const wall = wallClock(iso, c.zone)
  return wall && isExcelDay(wall.slice(0, 10)) ? { time: wall } : iso
}

// A work item's title, linked to the item.
const item = (c: Context, id: number, title: string): Cell => ({ text: title, url: c.v.workItemUrl(id) })

// A page of the project, linked when the page knows the project's address.
const inProject = (c: Context, path: string, text: string): Cell => (c.v.projectUrl ? { text, url: `${c.v.projectUrl}${path}` } : text)

// A Bug by its own work item type and id, as the page names it.
const bugName = (b: { id: number; type?: string }) => `${b.type || "Bug"} ${b.id}`

export function sheetsOf(o: Overview, v: PageView, version: string): Sheet[] {
  const c: Context = { o, v, zone: v.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone }
  return [
    summary(c, version),
    suites(c),
    cases(c),
    bugs(c),
    retest(c),
    blocked(c),
    linked(c),
    since(c),
    ...(o.builds.length > 1 ? [builds(c)] : []),
    ...(o.configurations.length > 1 ? [configurations(c)] : []),
    ...(o.facts.trend ? [trend(o.facts.trend)] : []),
    signoffs(c),
  ]
}

// The plan, what was decided, whether it meets its exit criteria, the counts and each exit criterion, the unmet ones first as the page gives them.
// Every value sits at the left and the sheet shows no gridlines, so it reads as a form.
function summary(c: Context, version: string): Sheet {
  const { o, v } = c
  const plan = o.facts.plan
  const g = o.gonogo
  const rows: Cell[][] = []
  const row = (field: string, value: Cell, rule: Cell = null, actual: Cell = null) => rows.push([field, value, rule, actual])
  row("Plan", inProject(c, PATHS.plan(plan.id), plan.name))
  row("Plan ID", plan.id)
  row("Project", v.project ?? null)
  row("Organization", v.organization ?? null)
  row("Iteration", plan.iteration)
  row("Owner", name(plan.owner))
  row("Start date", day(plan.startDate))
  row("End date", day(plan.endDate))
  row("Plan state", plan.active ? "Active" : "Inactive")
  row("As of", time(c, v.readAt))
  row("Changes since", time(c, o.since))
  row("Time zone", c.zone)
  const { decision } = o.decision
  row("Decision", decision ? DECISION_WORDS[decision] : "None")
  row("Exit criteria", g.withheld ? "No verdict" : o.criteria.unmet ? "Not met" : "Met")
  if (!g.withheld) row("Exit criteria not met", o.criteria.unmet)
  if (g.withheld) row("Why no verdict", g.withheld)
  row("Pass rate", rate(o.counts))
  row("Points", o.counts.total)
  row("Applicable points", o.counts.total - o.counts.notApplicable)
  counts(o.counts).forEach((n, i) => row(COUNT_HEADINGS[i], n))
  row("Waiting for review", o.review.waiting)
  if (o.bugChanges === null) row("Bug changes", "Azure DevOps could not say what state each Bug was in yesterday, so the Since yesterday sheet has no Bug changes.")
  if (!g.withheld) {
    if (g.untested) row("Exit criterion", "Not met", UNTESTED_RULE, g.untested)
    for (const r of [...g.criteria.filter(r => !r.met), ...g.criteria.filter(r => r.met)]) row("Exit criterion", r.met ? "Met" : "Not met", r.rule, r.actual)
  }
  row("Extension version", version)
  row("Layout", LAYOUT)
  const [field, value, ...others] = columns("Field", "Value", "Rule", "What the plan shows")
  return { name: "Summary", columns: [field, { ...value, align: "left" }, ...others], rows, filter: false, gridlines: false }
}

// Each suite with the suites under it, in the tree's order.
function suites(c: Context): Sheet {
  const { o } = c
  const totals = suiteTotals(o.suites)
  return {
    name: "Suites",
    columns: columns("Suite ID", "Suite", "Depth", "Requirement", ...COUNT_HEADINGS, "Points", "Pass rate"),
    rows: o.suites.map((s, i) => [
      s.id,
      inProject(c, PATHS.suite(o.facts.plan.id, s.id), s.name),
      s.depth,
      s.requirementId === null ? null : item(c, s.requirementId, `Requirement ${s.requirementId}`),
      ...counts(totals[i]),
      totals[i].total,
      rate(totals[i]),
    ]),
  }
}

// Every case of every suite, failed first, then blocked, not run, passed and not applicable, each
// outcome's cases in the plan's order, with its runs that passed of those that passed, failed or
// were blocked.
function cases(c: Context): Sheet {
  const { o } = c
  const all = byWorst(inPlanOrder(o.suites).flatMap(s => s.cases.map(k => ({ s, k }))), x => worstOf(x.k.counts))
  return {
    name: "Cases",
    columns: columns("Case ID", "Case", "Suite ID", "Suite", "Worst outcome", ...COUNT_HEADINGS, "Runs passed", "Runs counted", "Run pass rate"),
    rows: all.map(({ s, k }) => [
      k.caseId,
      item(c, k.caseId, k.title),
      s.id,
      inProject(c, PATHS.suite(o.facts.plan.id, s.id), s.name),
      OUTCOME_WORDS[worstOf(k.counts)],
      ...counts(k.counts),
      k.runs.passed,
      k.runs.of,
      k.runs.of ? { percent: Math.floor((k.runs.passed * 100) / k.runs.of) } : null,
    ]),
  }
}

// The Bugs the plan found, then those under test, then the work items outside the Bug category, each
// group in the page's order. Only a Bug the plan found counts toward the exit
// criteria, so the others read Not counted.
function bugs(c: Context): Sheet {
  const { o } = c
  const caseList = (list: BugRow["cases"]) => list.map(k => `Case ${k.caseId}`).join(", ") || null
  const parent = (id: number | null): Cell => (id === null ? null : { number: id, url: c.v.workItemUrl(id) })
  const bugRow = (group: string, r: BugRow, criteria: string): Cell[] => {
    const b = r.bug
    return [group, b.id, b.type || "Bug", item(c, b.id, b.title), b.severity, b.state, name(b.assignedTo), day(b.targetDate), criteria, r.held, parent(b.under), caseList(r.cases)]
  }
  return {
    name: "Bugs",
    columns: columns("Group", "ID", "Type", "Title", "Severity", "State", "Assigned to", "Target date", "Exit criteria", "Cases failed or blocked", "Parent ID", "Cases"),
    rows: [
      ...o.bugs.map(r => bugRow("Found by this plan", r, r.holds ? "Not met" : "Met")),
      ...o.underTest.map(r => bugRow("Under test", r, "Not counted")),
      ...o.others.map(r => {
        const t = r.item
        return ["Outside the Bug category", t.id, t.type, item(c, t.id, t.title), null, t.state, name(t.assignedTo), null, "Not counted", null, null, caseList(r.cases)]
      }),
    ],
  }
}

function retest(c: Context): Sheet {
  return {
    name: "Retest queue",
    columns: columns("Case ID", "Case", "Configuration", "Outcome", "Bugs", "Tester"),
    rows: c.o.retest.map(r => [r.caseId, item(c, r.caseId, r.title), r.configuration, r.outcomeName ?? OUTCOME_WORDS[r.outcome], r.bugs.map(bugName).join(", ") || null, name(r.owner)]),
  }
}

// A row for each thing a blocked point waits on: an open Bug, the comment of its latest result, or nothing recorded.
function blocked(c: Context): Sheet {
  const waits = (w: WaitsOn | null): Cell[] =>
    w === null ? ["Nothing recorded", null, null, null]
      : w.kind === "bug" ? [w.bug.type || "Bug", w.bug.id, item(c, w.bug.id, w.bug.title), name(w.owner)]
        : w.kind === "note" ? ["Note", null, w.text, name(w.owner)]
          : ["Nothing recorded", null, null, name(w.owner)]
  return {
    name: "Blocked",
    columns: columns("Point ID", "Case ID", "Case", "Configuration", "Waits on", "Work item ID", "Title or note", "Owner"),
    rows: c.o.blocked.flatMap(r => (r.waitsOn.length ? r.waitsOn : [null]).map(w => [r.pointId, r.caseId, item(c, r.caseId, r.title), r.configuration, ...waits(w)])),
  }
}

function linked(c: Context): Sheet {
  return {
    name: "Linked work items",
    columns: columns("ID", "Type", "Title", "State", "Assigned to"),
    rows: c.o.facts.tasks.map(t => [t.id, t.type, item(c, t.id, t.title), t.state, name(t.assignedTo)]),
  }
}

// Every outcome that changed since yesterday began, latest first, then every Bug that changed state.
function since(c: Context): Sheet {
  const { o } = c
  return {
    name: "Since yesterday",
    columns: columns("Change", "ID", "Title", "Configuration", "Was", "Now", "When"),
    rows: [
      ...o.outcomeChanges.map(x => ["Outcome", x.caseId, item(c, x.caseId, x.title), x.configuration, x.fromName ?? OUTCOME_WORDS[x.from], x.toName ?? OUTCOME_WORDS[x.to], time(c, x.at)]),
      ...(o.bugChanges ?? []).map(x => ["Bug state", x.bug.id, item(c, x.bug.id, x.bug.title), null, x.from ?? "Not filed yet", x.to, null]),
    ],
  }
}

function builds(c: Context): Sheet {
  return {
    name: "Builds",
    columns: columns("Build", ...COUNT_HEADINGS, "Points", "Earlier results", "Latest result"),
    rows: c.o.builds.map(b => [b.build ? inProject(c, PATHS.build(b.build.id), b.build.number) : "No build", ...counts(b.counts), b.counts.total, b.earlier, time(c, b.last)]),
  }
}

function configurations(c: Context): Sheet {
  return {
    name: "Configurations",
    columns: columns("Configuration", ...COUNT_HEADINGS, "Points", "Pass rate"),
    rows: c.o.configurations.map(x => [x.configuration, ...counts(x.counts), x.counts.total, rate(x.counts)]),
  }
}

function trend(days: readonly TrendDay[]): Sheet {
  return {
    name: "Trend",
    columns: columns("Day", ...COUNT_HEADINGS, "Points", "Pass rate"),
    rows: days.map(d => [day(d.date), ...counts(d.counts), d.counts.total, rate(d.counts)]),
  }
}

// Every sign-off on the record, oldest first, with whether it stands and who changed its comment later.
// The sign-in names of accounts stay out of the file.
function signoffs(c: Context): Sheet {
  return {
    name: "Sign-offs",
    columns: columns("Name", "Role", "When", "Decision", "Exit criteria", "Exit criteria not met", "Pass rate", ...COUNT_HEADINGS, "Waiting for review", "Note", "Status", "Status since", "Reason", "Changed later", "Changed by", "Changed at"),
    rows: c.o.facts.signoffs.map(s => {
      const status: Cell[] = s.withdrawn ? ["Withdrawn", time(c, s.withdrawn.at), s.withdrawn.reason]
        : s.replaced ? ["Replaced", time(c, s.replaced.at), null]
          : ["Stands", null, null]
      const changed: Cell[] = s.changed ? [s.changed.deleted ? "Deleted from the Discussion" : "Edited", s.changed.by || null, time(c, s.changed.at)] : [null, null, null]
      return [s.name, s.role, time(c, s.at), decidedWords(s), s.verdict === "go" ? "Met" : "Not met", s.criteria ? s.criteria.unmet : null, { percent: s.passPercent }, ...counts(s.counts), s.review ? s.review.waiting : null, s.note, ...status, ...changed]
    }),
  }
}
