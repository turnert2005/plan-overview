// The Word report of one plan: a cover, the verdict and what is needed, then each section the page shows,
// in its order, with every row of each list the page shortens and only the cases not yet passed, since
// the workbook lists every case. Text from Azure DevOps, such as titles, names, states and notes, goes in
// a paragraph or cell of its own, exactly as given, and never inside the report's own sentences. The
// plan's description stays out. Pure: no SDK, no DOM, no clock; the caller adds when it was made.

import type { Block, Cover, DocCell, Verbatim } from "./docx"
import { UNTESTED_RULE } from "./gonogo"
import { byWorst, passPercent, suiteTotals, worstOf, type Bug, type CaseRow, type Counts, type Outcome, type Person, type SuiteRow } from "./model"
import type { BugRow, WaitsOn } from "./needs"
import type { Overview } from "./overview"
import { criteriaThen, datesWords, decidedWords, decisionWords, PATHS, SECTIONS, tabsOf, unreadWords, verdictLine, type PageView, type SectionId } from "./render"
import { REVIEW_RULE, reviewWords, uncountedWords } from "./review"
import { countsWords, dayWords, HELD_WORDS, notRunRateWords, OUTCOME_WORDS, passWords, percentWords, plural, timeWords, unbroken, zonedDayWords } from "./words"

export interface Report {
  cover: Cover
  blocks: Block[]
  // The document's title, and the words in the header of each page after the cover.
  title: string
  header: string
}

interface Context {
  o: Overview
  v: PageView
  locale: string
}

const COUNT_COLUMNS = ["Passed", "Failed", "Blocked", "Not run", "Not applicable"]

// The outcomes that leave a case not yet passed, when they are its worst.
const NOT_PASSED: readonly Outcome[] = ["failed", "blocked", "notRun"]

const heading = (level: 1 | 2 | 3, text: string): Block => ({ heading: level, text })
const paragraph = (text: string): Block => ({ paragraph: text })
const table = (columns: string[], rows: DocCell[][]): Block => ({ table: { columns, rows } })

const verbatim = (text: string, url?: string): Verbatim => (url === undefined ? { verbatim: text } : { verbatim: text, url })

// Text a person typed, or an empty cell when they typed none.
const typed = (text: string): DocCell => (text ? verbatim(text) : null)

const person = (p: Person | null, none = "No one"): DocCell => (p ? verbatim(p.name) : none)

// An outcome by its own name when it has one, such as Inconclusive, or else by the report's word for it.
const outcome = (o: Outcome, name?: string): DocCell => (name ? verbatim(name) : OUTCOME_WORDS[o])

// A work item's title, linked to the work item.
const item = (c: Context, id: number, title: string): Verbatim => verbatim(title, c.v.workItemUrl(id))

// A name linked into the project, or the name alone when the page has no address for the project.
const inProject = (c: Context, path: string, text: string): Verbatim => verbatim(text, c.v.projectUrl ? `${c.v.projectUrl}${path}` : undefined)

const time = (c: Context, iso: string) => unbroken(timeWords(iso, c.locale, c.v.timeZone)) || "Not known"

// Words and the time after them, or the words alone when the time cannot be read.
const stamped = (c: Context, words: string, iso: string) => [words, unbroken(timeWords(iso, c.locale, c.v.timeZone))].filter(Boolean).join(" ")

const countCells = (counts: Counts): DocCell[] => [counts.passed, counts.failed, counts.blocked, counts.notRun, counts.notApplicable]

// The pass rate, or an empty cell when no point applies.
const rate = (counts: Counts): DocCell => (counts.total > counts.notApplicable ? { percent: passPercent(counts) } : null)

const severity = (b: Bug): DocCell => b.severity ?? "None"

const target = (c: Context, b: Bug): DocCell => (b.targetDate ? unbroken(zonedDayWords(b.targetDate, c.locale, c.v.timeZone)) : "None")

const caseIds = (cases: readonly { caseId: number }[]) => (cases.length ? cases.map(k => k.caseId).join(", ") : "None")

const runsWords = (runs: CaseRow["runs"]) => unbroken(runs.of === 0 ? "Not run yet" : `${runs.passed} of ${plural(runs.of, "run")} passed`)

function coverOf(c: Context, version: string, exporter: string): Cover {
  const { o, v } = c
  const plan = o.facts.plan
  const known = (text: string | undefined): DocCell => (text?.trim() ? verbatim(text) : "Not known")
  return {
    title: "Test plan report",
    subtitle: `Plan ${plan.id}`,
    fields: [
      ["Plan", inProject(c, PATHS.plan(plan.id), plan.name)],
      ["Plan ID", plan.id],
      ["Project", known(v.project)],
      ["Organization", known(v.organization)],
      ["Iteration", plan.iteration.trim() ? verbatim(plan.iteration) : "No iteration"],
      ["Owner", plan.owner ? verbatim(plan.owner.name) : "No owner"],
      ["Exported by", known(exporter)],
      ["As of", (v.readAt && unbroken(timeWords(v.readAt, c.locale, v.timeZone))) || "Not known"],
      ["Extension version", version],
    ],
  }
}

// The headline in bold, who decided it, the plan's dates and how many points pass, what the count waits on, the work
// items the verdict may leave out, then each exit criterion, the unmet first, or why there is no verdict.
function verdictBlocks(c: Context): Block[] {
  const { o, v, locale } = c
  const g = o.gonogo
  const decided = decisionWords(o, iso => unbroken(timeWords(iso, locale, v.timeZone)))
  const blocks: Block[] = [
    { paragraph: [{ text: verdictLine(o, v), bold: true }] },
    ...(decided ? [paragraph(decided)] : []),
    paragraph(datesWords(o.facts.plan, v.today, locale, v.timeZone)),
    paragraph(`${passWords(o.counts, o.passPercent)} Points: ${countsWords(o.counts)}.`),
  ]
  const rateNote = notRunRateWords(o.counts)
  if (rateNote) blocks.push(paragraph(rateNote))
  const review = reviewWords(o.review)
  if (review) {
    blocks.push(paragraph(`${review} ${REVIEW_RULE}`))
    if (o.waiting.length) {
      blocks.push(table(["Case ID", "Case", "Configuration", "Outcome"], o.waiting.map(w =>
        [w.caseId, item(c, w.caseId, w.title), verbatim(w.configuration), outcome(w.outcome, w.outcomeName)])))
    }
  }
  const uncounted = uncountedWords(o.uncounted)
  if (uncounted) blocks.push(paragraph(uncounted))
  const unread = unreadWords(o.facts.unread, String)
  if (unread) blocks.push(paragraph(unread))
  const linked = o.linkedToFailing
  if (linked.length) {
    blocks.push(paragraph(linked.length === 1
      ? "1 Bug would not meet the exit criteria and is tested by a case that fails, but no result of this plan is associated with it, so the verdict leaves it out. Associate it with a failed result to count it."
      : `${linked.length} Bugs would not meet the exit criteria and are tested by a case that fails, but no result of this plan is associated with them, so the verdict leaves them out. Associate one with a failed result to count it.`))
    blocks.push(table(["ID", "Bug", "Severity", "State"], linked.map(b => [b.id, item(c, b.id, b.title), severity(b), verbatim(b.state)])))
  }
  if (g.withheld) return [...blocks, paragraph(g.withheld)]
  const rows: DocCell[][] = [
    ...(g.untested ? [["Not met", UNTESTED_RULE, g.untested]] : []),
    ...g.criteria.filter(k => !k.met).map(k => ["Not met", k.rule, k.actual]),
    ...g.criteria.filter(k => k.met).map(k => ["Met", k.rule, k.actual]),
  ]
  if (rows.length) {
    blocks.push(paragraph("Each exit criterion sits beside what the plan shows, and the unmet ones come first."), table(["Result", "Exit criterion", "What the plan shows"], rows))
  }
  return blocks
}

// Each Bug that holds the go-live, and how many points are blocked and wait for a retest, which their
// sections list.
function neededBlocks(c: Context): Block[] {
  const { o } = c
  const blocked = o.blocked.length
  const retest = o.retest.length
  return [
    heading(2, "Bugs that do not meet the exit criteria"),
    o.holding.length
      ? table(["ID", "Bug", "Severity", "State", "Assigned to", "Target date", "Cases failed or blocked"], o.holding.map(r =>
        [r.bug.id, item(c, r.bug.id, r.bug.title), severity(r.bug), verbatim(r.bug.state), person(r.bug.assignedTo), target(c, r.bug), r.held]))
      : paragraph("No Bug fails the exit criteria."),
    heading(2, "Blocked cases"),
    paragraph(blocked === 0 ? "No case is blocked."
      : blocked === 1 ? "1 point is blocked, and the Blocked section says what it waits on."
        : `${blocked} points are blocked, and the Blocked section says what each waits on.`),
    heading(2, "Retest queue"),
    paragraph(retest === 1 ? "1 point waits for a retest, and the Retest queue section gives it."
      : retest > 1 ? `${retest} points wait for a retest, and the Retest queue section lists them.`
        : o.retestProblem ? "The retest queue stays empty whatever the Bugs do, and the Retest queue section says why."
          : "No case waits for a retest."),
  ]
}

function outcomesBlocks(c: Context): Block[] {
  const { o } = c
  if (!o.suites.length) return [paragraph("The plan has no suites yet.")]
  const planId = o.facts.plan.id
  const suite = (s: SuiteRow) => inProject(c, PATHS.suite(planId, s.id), s.name)
  const totals = suiteTotals(o.suites)
  const requirements = o.suites.some(s => s.requirementId !== null)
  const blocks: Block[] = [
    paragraph("Each suite counts its own points and those of the suites under it. A run counts when it passed, failed or was blocked."),
    table(["Suite", "Level", ...COUNT_COLUMNS, "Pass rate", ...(requirements ? ["Requirement"] : [])], o.suites.map((s, i) => [
      suite(s), s.depth + 1, ...countCells(totals[i]), rate(totals[i]),
      ...(requirements ? [s.requirementId === null ? null : { text: `Requirement ${s.requirementId}`, url: c.v.workItemUrl(s.requirementId) }] : []),
    ])),
  ]
  if (!o.suites.some(s => s.cases.length)) return blocks
  const open = o.suites.map(s => ({ s, cases: byWorst(s.cases.filter(k => NOT_PASSED.includes(worstOf(k.counts))), k => worstOf(k.counts)) })).filter(x => x.cases.length)
  blocks.push(heading(2, "Cases not yet passed"), paragraph(open.length
    ? "Each suite lists its cases whose worst outcome is failed, blocked or not run. The workbook lists every case."
    : "Every case has passed or does not apply. The workbook lists every case."))
  for (const { s, cases } of open) {
    blocks.push(heading(3, `Suite ${s.id}`), suite(s), table(["Case ID", "Case", "Worst outcome", ...COUNT_COLUMNS, "Runs"], cases.map(k =>
      [k.caseId, item(c, k.caseId, k.title), OUTCOME_WORDS[worstOf(k.counts)], ...countCells(k.counts), runsWords(k.runs)])))
  }
  return blocks
}

function trendBlocks(c: Context): Block[] {
  const { o, v, locale } = c
  const days = o.facts.trend
  if (days === null) return [paragraph("Analytics could not be read, so the trend is not shown.")]
  if (!days.length) return [paragraph("Analytics has no daily snapshot of this plan yet.")]
  const f = o.forecast
  const words = f
    ? `At the pace of the last 7 days, ${f.passed} of ${f.applicable} applicable points pass by ${unbroken(zonedDayWords(f.date, locale, v.timeZone))}.`
    : !o.facts.plan.endDate ? "The plan has no end date, so there is no forecast."
      : days.length < 2 ? "A forecast needs snapshots from two days."
        : "The plan's end date has passed, so there is no forecast."
  return [
    paragraph(`${words} Analytics counts each day in the organization's time zone.`),
    table(["Day", ...COUNT_COLUMNS, "Points", "Pass rate"], days.map(d => [unbroken(dayWords(d.date, locale)), ...countCells(d.counts), d.counts.total, rate(d.counts)])),
  ]
}

// A table of Bugs. Those under test have no Exit criteria column, since none counts, and their cases are the
// cases linked to them. A column a plan would leave empty, such as Type when every one is a Bug, is left out.
function bugTable(c: Context, rows: readonly BugRow[], found: boolean): Block {
  const typed = rows.some(r => (r.bug.type || "Bug") !== "Bug")
  const parents = rows.some(r => r.bug.under !== null)
  const columns = [
    "ID", "Bug", ...(typed ? ["Type"] : []), "Severity", "State", "Assigned to", "Target date", ...(found ? ["Exit criteria"] : []),
    found ? "Cases failed or blocked" : "Linked cases failed or blocked", found ? "Case IDs" : "Linked case IDs", ...(parents ? ["Parent ID"] : []),
  ]
  return table(columns, rows.map(r => {
    const b = r.bug
    return [
      b.id, item(c, b.id, b.title), ...(typed ? [b.type ? verbatim(b.type) : "Bug"] : []), severity(b), verbatim(b.state), person(b.assignedTo), target(c, b),
      ...(found ? [r.holds ? "Not met" : "Met"] : []), r.held, caseIds(r.cases),
      ...(parents ? [b.under === null ? null : { text: String(b.under), url: c.v.workItemUrl(b.under) }] : []),
    ]
  }))
}

function bugsBlocks(c: Context): Block[] {
  const { o } = c
  const under = o.bugs.some(r => r.bug.under !== null) ? " A Bug whose parent is a work item linked to the plan counts as found too." : ""
  const blocks: Block[] = [
    heading(2, "Found by this plan"),
    ...(o.bugs.length
      ? [paragraph(`A test of this plan found each Bug below, and the open ones come first, then those ready for retest, then the Closed ones, each by priority and then by the most cases failed or blocked. ${HELD_WORDS}${under}`), bugTable(c, o.bugs, true)]
      : [paragraph("No test of this plan has found a Bug.")]),
    heading(2, "Under test"),
    ...(o.underTest.length
      ? [paragraph("The cases test or relate to each Bug below, such as a fix delivered as a Bug or a defect found in use. No result of this plan names them. They do not count toward the exit criteria."),
        bugTable(c, o.underTest, false)]
      : [paragraph("No case tests a Bug that this plan did not find.")]),
  ]
  if (o.others.length) {
    blocks.push(
      heading(2, "Outside the Bug category"),
      paragraph("A result of this plan names each work item below, but its type is not one of the project's Bug types, such as a custom defect type. They do not count toward the exit criteria."),
      table(["ID", "Work item", "Type", "State", "Assigned to", "Case IDs"], o.others.map(r =>
        [r.item.id, item(c, r.item.id, r.item.title), verbatim(r.item.type), verbatim(r.item.state), person(r.item.assignedTo), caseIds(r.cases)])),
    )
  }
  return blocks
}

// The ready-for-retest state and who set the project's retest default each come after a sentence of
// their own, since both are text from Azure DevOps.
function retestBlocks(c: Context): Block[] {
  const { o, v } = c
  const state = o.settings.readyForRetest
  const blocks: Block[] = [paragraph("Each case below failed or was blocked, and its Bug is in the state that is ready for a retest. A Bug a test found is retested only on the configurations where it was found.")]
  if (state.trim()) blocks.push(paragraph("A Bug is ready for a retest in this state:"), verbatim(state))
  const set = v.retestDefault
  if (set) {
    const when = unbroken(timeWords(set.at, c.locale, v.timeZone))
    const lead = `The plan has no exit criteria of its own, so the state is the project's retest default.`
    if (set.by.trim()) blocks.push(paragraph(`${lead} It was set${when ? ` on ${when}` : ""} by this person:`), verbatim(set.by))
    else blocks.push(paragraph(when ? `${lead} It was set on ${when}.` : lead))
  }
  if (o.retest.length) {
    blocks.push(table(["Case ID", "Case", "Configuration", "Outcome", "Bug IDs", "Tester"], o.retest.map(r =>
      [r.caseId, item(c, r.caseId, r.title), verbatim(r.configuration), outcome(r.outcome, r.outcomeName), r.bugs.map(b => b.id).join(", "), person(r.owner)])))
  } else if (o.retestProblem) {
    // The problem names the state when the project has none of that name, so the report says it in words of its own.
    blocks.push(paragraph(state.trim()
      ? "The project's Bug types have no state with that name, so the retest queue stays empty until the exit criteria name one they have."
      : o.retestProblem))
  } else blocks.push(paragraph("No case waits for a retest."))
  return blocks
}

function waitsCells(c: Context, w: WaitsOn): DocCell[] {
  if (w.kind === "bug") return [w.bug.type ? verbatim(w.bug.type) : "Bug", w.bug.id, item(c, w.bug.id, w.bug.title), person(w.owner)]
  if (w.kind === "note") return ["Note", null, verbatim(w.text), person(w.owner)]
  return ["Nothing recorded", null, null, person(w.owner)]
}

// A row for each thing a blocked point waits on.
function blockedBlocks(c: Context): Block[] {
  const { o } = c
  if (!o.blocked.length) return [paragraph("No case is blocked.")]
  const rows = o.blocked.flatMap(r => {
    const point: DocCell[] = [r.caseId, item(c, r.caseId, r.title), verbatim(r.configuration)]
    const waits: WaitsOn[] = r.waitsOn.length ? r.waitsOn : [{ kind: "unknown", owner: null }]
    return waits.map(w => [...point, ...waitsCells(c, w)])
  })
  return [
    paragraph("Each blocked point below shows what it waits on: the Bugs its latest result links, or else the first sentence of that result's comment."),
    table(["Case ID", "Case", "Configuration", "Waits on", "ID", "Title or note", "Owner"], rows),
  ]
}

function linkedBlocks(c: Context): Block[] {
  const tasks = c.o.facts.tasks
  if (!tasks.length) return [paragraph("No work item is linked to the test plan.")]
  return [
    paragraph(`${plural(tasks.length, "work item")} ${tasks.length === 1 ? "is" : "are"} linked to the test plan.`),
    table(["ID", "Work item", "Type", "State", "Assigned to"], tasks.map(t => [t.id, item(c, t.id, t.title), verbatim(t.type), verbatim(t.state), person(t.assignedTo)])),
  ]
}

// Every change since yesterday, with no limit, each time linked to its result.
function sinceBlocks(c: Context): Block[] {
  const { o, v } = c
  const recorded = o.runsSince === 0 ? "No result was recorded." : o.runsSince === 1 ? "1 result was recorded." : `${o.runsSince} results were recorded.`
  const repeated = o.rolledUpSince === 0 ? ""
    : o.rolledUpSince === 1 ? " 1 more is in a run that records again what other runs recorded, such as a roll-up for a sign-off, so it is left out."
      : ` ${o.rolledUpSince} more are in a run that records again what other runs recorded, such as a roll-up for a sign-off, so they are left out.`
  const when = (runId: number, resultId: number, at: string): DocCell =>
    v.projectUrl ? { text: time(c, at), url: `${v.projectUrl}${PATHS.result(runId, resultId)}` } : time(c, at)
  const changes = o.bugChanges
  return [
    paragraph(`This section covers the 24 hours since ${time(c, o.since)}. ${recorded}${repeated}`),
    heading(2, "Outcomes that changed"),
    o.outcomeChanges.length
      ? table(["Case ID", "Case", "Configuration", "Was", "Now", "When"], o.outcomeChanges.map(x =>
        [x.caseId, item(c, x.caseId, x.title), verbatim(x.configuration), outcome(x.from, x.fromName), outcome(x.to, x.toName), when(x.runId, x.resultId, x.at)]))
      : paragraph("No point's outcome changed."),
    heading(2, "Bugs that changed state"),
    changes === null ? paragraph("Azure DevOps could not say what state each Bug was in yesterday, so Bug changes are not shown.")
      : changes.length
        ? table(["ID", "Bug", "Was", "Now"], changes.map(x => [x.bug.id, item(c, x.bug.id, x.bug.title), x.from === null ? "Not filed yet" : verbatim(x.from), verbatim(x.to)]))
        : paragraph("No Bug changed state."),
  ]
}

function buildsBlocks(c: Context): Block[] {
  const { o } = c
  const blocks: Block[] = [heading(2, "Builds")]
  if (o.builds.length) {
    const earlier = o.builds.reduce((n, b) => n + b.earlier, 0)
    blocks.push(
      paragraph("Each build counts the latest result of each point run in it, and the build with the latest result comes first. A run that records again what other runs recorded, such as a roll-up for a sign-off, is left out. A run whose name starts with Roll-up counts as one when other runs have each of its points."),
      table(["Build", ...COUNT_COLUMNS, "Latest result"], o.builds.map(b =>
        [b.build ? inProject(c, PATHS.build(b.build.id), b.build.number) : "No build", ...countCells(b.counts), time(c, b.last)])),
    )
    if (earlier === 1) blocks.push(paragraph("The counts leave out 1 earlier result, replaced by a later result of the same point in the same row."))
    else if (earlier > 1) blocks.push(paragraph(`The counts leave out ${earlier} earlier results, each replaced by a later result of the same point in the same row.`))
  } else blocks.push(paragraph("No result is recorded yet."))
  blocks.push(heading(2, "Configurations"))
  const configs = o.configurations
  if (!configs.length) blocks.push(paragraph("The plan has no test points yet."))
  else if (configs.length === 1) blocks.push(paragraph("Every point runs on one configuration:"), verbatim(configs[0].configuration))
  else blocks.push(table(["Configuration", ...COUNT_COLUMNS, "Pass rate"], configs.map(k => [verbatim(k.configuration), ...countCells(k.counts), rate(k.counts)])))
  return blocks
}

// Each sign-off and where it stands, then each withdrawal with its reason and each later change to its
// comment. The sign-in names of the accounts stay out.
function signoffBlocks(c: Context): Block[] {
  const signoffs = c.o.facts.signoffs
  const intro = paragraph("Each row names who signed off on the plan, what they decided, and the exit criteria and pass rate at the time. While anyone's No go stands, the page shows No go. A later sign-off replaces the same person's earlier one, and each person can withdraw their own. " +
    "Each sign-off is also recorded in the Discussion of the plan's work item, which keeps who made it and when.")
  if (!signoffs.length) return [intro, paragraph("No one has signed off on this plan yet.")]
  const review = signoffs.some(s => (s.review?.waiting ?? 0) > 0)
  const blocks: Block[] = [
    intro,
    table(["Name", "Role", "When", "Decision", "Exit criteria", "Passing", ...(review ? ["Waiting for review"] : []), "Note", "Status"], signoffs.map(s => [
      typed(s.name), typed(s.role), time(c, s.at), decidedWords(s), criteriaThen(s), percentWords(s.passPercent, s.counts.passed),
      ...(review ? [s.review ? s.review.waiting : "Not recorded"] : []),
      typed(s.note),
      s.withdrawn ? stamped(c, "Withdrawn", s.withdrawn.at) : s.replaced ? stamped(c, "Replaced", s.replaced.at) : "Stands",
    ])),
  ]
  const withdrawals = signoffs.flatMap(s => (s.withdrawn ? [{ s, w: s.withdrawn }] : []))
  if (withdrawals.length) {
    blocks.push(heading(2, "Withdrawals"), table(["Name", "Signed", "Withdrawn", "Reason"], withdrawals.map(({ s, w }) =>
      [typed(s.name), time(c, s.at), time(c, w.at), typed(w.reason)])))
  }
  const changes = signoffs.flatMap(s => (s.changed ? [{ s, x: s.changed }] : []))
  if (changes.length) {
    blocks.push(
      heading(2, "Later changes"),
      paragraph("Each sign-off counts as first written, even when someone edited or deleted its comment later."),
      table(["Name", "Signed", "Change", "Changed by", "Changed at"], changes.map(({ s, x }) =>
        [typed(s.name), time(c, s.at), x.deleted ? "Deleted from the Discussion" : "Edited", x.by.trim() ? verbatim(x.by) : "Not known", time(c, x.at)])),
    )
  }
  return blocks
}

// The sections the report holds. Rounds waits until the toolkit asks for it, so the layout and its
// number stay as they are.
const SECTION_BLOCKS: Record<Exclude<SectionId, "rounds">, (c: Context) => Block[]> = {
  outcomes: outcomesBlocks,
  trend: trendBlocks,
  bugs: bugsBlocks,
  retest: retestBlocks,
  blocked: blockedBlocks,
  linked: linkedBlocks,
  since: sinceBlocks,
  builds: buildsBlocks,
  signoff: signoffBlocks,
}

// The report of the plan as the page read it, made by the version given and exported by the person
// named, who may be empty when the page cannot tell.
export function reportOf(o: Overview, v: PageView, version: string, exporter: string): Report {
  const c: Context = { o, v, locale: v.locale ?? "en-US" }
  const blocks: Block[] = [heading(1, "Go/no-go"), ...verdictBlocks(c), heading(1, "What is needed"), ...neededBlocks(c)]
  for (const id of tabsOf(o)) {
    if (id === "summary" || id === "rounds") continue
    blocks.push(heading(1, SECTIONS.find(s => s.id === id)!.title), ...SECTION_BLOCKS[id](c))
  }
  const title = `Test plan report for plan ${o.facts.plan.id}`
  return { cover: coverOf(c, version, exporter), blocks, title, header: title }
}
