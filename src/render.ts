// The drawing of the page: the header, the go/no-go, the "What is needed" band and every section, in
// the one-page view or the tab view, and the sign-off sheet that prints. Pure: it returns one string of
// HTML, and every text from Azure DevOps or from a team is escaped. The hub (src/hub.ts) wires the
// controls through their data attributes.

import { miniBar, outcomeBar, OUTCOME_CLASS, trendChart, trendLegend, trendTable, TREND_WIDTH } from "./chart"
import { holdingOf, holdsGoLive, isClosed, UNTESTED_RULE, type CriterionResult } from "./gonogo"
import { safeHtml } from "./html"
import { inPlanOrder, suiteTotals, worstOf, WORST_FIRST, type Bug, type CaseRow, type Counts, type Outcome, type Person, type PlanChoice, type PlanInfo, type Result } from "./model"
import { bugsByState, sameState, type BlockedRow, type BugRow, type OtherRow, type RetestRow, type WaitsOn } from "./needs"
import type { Overview } from "./overview"
import { isPendingReview, judgeOf, REVIEW_RULE, reviewWords, uncountedWords } from "./review"
import { roundsCompared, runsByRound, type Movement, type RoundOutcome, type RoundRow } from "./rounds"
import { madeBy, stands, type Decision, type Signoff, type Standing } from "./signoff"
import { daysBetween } from "./trend"
import { configurationName, countsWords, criteriaWords, DECISION_WORDS, escapeHtml as esc, FOUND_ORDER_WORDS, HELD_WORDS, NO_GAP, NO_REASON, notRunRateWords, OUTCOME_WORDS, passWords, percentWords, plural, reasonsWords, timeWords, wallClock, zonedDayWords, zonedSpanWords } from "./words"

export const SECTIONS = [
  { id: "outcomes", title: "Outcomes" },
  { id: "rounds", title: "Rounds" },
  { id: "trend", title: "Trend" },
  { id: "bugs", title: "Bugs" },
  { id: "retest", title: "Retest queue" },
  { id: "blocked", title: "Blocked" },
  { id: "linked", title: "Linked work items" },
  { id: "since", title: "Since yesterday" },
  { id: "builds", title: "Builds and configurations" },
  { id: "signoff", title: "Sign-off" },
] as const

export type SectionId = (typeof SECTIONS)[number]["id"]
export type TabId = "summary" | SectionId
export type Layout = "page" | "tabs"

export const TABS: readonly TabId[] = ["summary", ...SECTIONS.map(s => s.id)]

export const isTabId = (value: unknown): value is TabId => typeof value === "string" && (TABS as readonly string[]).includes(value)

// The hash of the host's URL that holds a tab, and the tab a hash holds, so that a reload, a shared
// link and the browser's back and forward each open the tab the viewer had.
export const tabHash = (id: TabId) => `tab=${id}`
export function tabOfHash(hash: unknown): TabId | null {
  const value = typeof hash === "string" ? new URLSearchParams(hash.replace(/^#/, "")).get("tab") : null
  return isTabId(value) ? value : null
}

// The sections a plan shows. Builds and configurations is left out when every result is in one build,
// or in none, and every point is on one configuration, since its tables would only repeat the outcomes.
function sectionsOf(o: Overview): SectionId[] {
  const builds = o.builds.length > 1 || o.configurations.length > 1
  return SECTIONS.map(s => s.id).filter(id => id !== "builds" || builds)
}

// The tabs a plan shows: Summary, then a tab for each section it shows.
export const tabsOf = (o: Overview): TabId[] => ["summary", ...sectionsOf(o)]

export interface PageView {
  layout: Layout
  // The tab shown in the tab view.
  tab: TabId
  // The plans the picker offers, the active ones first.
  plans: PlanChoice[]
  // What the viewer typed in the box that finds a plan, so a new drawing keeps it and the picker it narrows.
  planFind?: string
  // Each thing the page wants the viewer to know, such as settings it could not read, one sentence each.
  notes: string[]
  // The web address of a work item, by its id.
  workItemUrl: (id: number) => string
  // The project's web address, ending in a slash, from which the page links to the plan and to its
  // suites, builds and results in Azure DevOps. Without it they show as text.
  projectUrl?: string
  // The names of the project and the organization, which the printed sheet carries with the plan's id.
  project?: string
  organization?: string
  // The viewer's display name, or empty when the page cannot tell.
  viewer: string
  // The id and sign-in name of the viewer's account, which tell the page which sign-offs are theirs.
  viewerId?: string
  viewerLogin?: string
  // Today, as yyyy-mm-dd.
  today: string
  locale?: string
  timeZone?: string
  // What the viewer typed in the sign-off form, kept when it had problems, and whether the viewer is
  // checking it before it is recorded.
  signoff?: { decision?: Decision; role: string; note: string; problems: string[]; confirm?: boolean }
  // The viewer's sign-off they are withdrawing, by the comment that holds it, with the reason typed so
  // far and its problems.
  withdraw?: { id: number; reason: string; problems: string[] }
  // How the viewer finds and sorts the cases.
  cases?: CaseFilter
  // The case rows the viewer opened to list their results, by caseKey, and the files attached to each
  // result, by resultKey, as CaseRunsView gives them.
  casesOpen?: readonly string[]
  files?: ReadonlyMap<string, number | null>
  // The Bugs the viewer opened to show their gap, by id.
  bugsOpen?: readonly number[]
  // The keys of the parts the viewer opened, such as "cases", so a new drawing keeps them open.
  open?: readonly string[]
  // When the page read the plan, so a reader can tell how fresh the numbers are.
  readAt?: string
  // A problem the viewer must see first, such as a read again that failed, in one or two sentences.
  alert?: string
  // Whether the viewer asked to see every change in Since yesterday.
  sinceAll?: boolean
  // Whether the viewer asked to see every case in Rounds.
  roundsAll?: boolean
  // Whether the viewer's account is the plan owner's, so Rounds offers the form for round dates.
  ownsPlan?: boolean
  // Who set the project's retest default and when, given only when the plan's ready-for-retest state
  // is that default.
  retestDefault?: { by: string; at: string }
}

// The most items each list of the band of what is needed shows. Its section lists the rest.
export const NEEDS_SHOWN = 10
// The most rows each table of Since yesterday shows until the viewer asks for every change.
export const SINCE_SHOWN = 100
// The most Bugs that hold the go-live the printed sheet lists. It counts the rest.
export const PRINT_SHOWN = 20
// The most cases the table of each case by round shows until the viewer asks for every case.
export const ROUNDS_SHOWN = 100

// How the cases are sorted: worst outcome first, in the suites' order, or by title.
export type CaseSort = "worst" | "suite" | "title"

export interface CaseFilter {
  // Words a case's title, id or suite must hold, in any case.
  text: string
  // An outcome at least one of the case's points must have, any, or an outcome waiting for review.
  outcome: Outcome | "any" | "waiting"
  sort: CaseSort
}

export const ANY_CASE: CaseFilter = { text: "", outcome: "any", sort: "worst" }

// The key of a case's row in the list of cases, by its suite and case, and the key of a result, by its
// run and id.
export const caseKey = (suiteId: number, caseId: number) => `${suiteId}-${caseId}`
export const resultKey = (r: Pick<Result, "runId" | "id">) => `${r.runId}-${r.id}`

// The case rows the viewer opened to list their results; the files attached to each result, by
// resultKey: how many, or null when they could not be read, while a result not here is still being
// read; and the viewer's locale and time zone, in which each result's time shows.
export interface CaseRunsView {
  open?: readonly string[]
  files?: ReadonlyMap<string, number | null>
  locale?: string
  timeZone?: string
}

export const isCaseSort = (value: unknown): value is CaseSort => value === "worst" || value === "suite" || value === "title"

export const isCaseOutcome = (value: unknown): value is CaseFilter["outcome"] =>
  value === "any" || value === "waiting" || (typeof value === "string" && Object.prototype.hasOwnProperty.call(OUTCOME_WORDS, value))

interface Draw {
  o: Overview
  v: PageView
  locale: string
  url: (id: number) => string
  // Whether the plan has any case, so a count can show its cases.
  cases: boolean
}

// One sentence in place of the page, as an alert when something failed, and Try again when a read failed.
export const messageHtml = (text: string, alert = false, retry = false): string =>
  `<p class="po-status" role="${alert ? "alert" : "status"}">${esc(text)}</p>` +
  (retry ? '<button type="button" data-action="retry">Try again</button>' : "")

// What a project with no test plans shows, with a link to Test Plans, where a plan is made.
export const noPlansHtml = (project: string) =>
  `<p class="po-status" role="status">This project has no test plans yet. Create a test plan in ${projectLink(project, PATHS.plans(), "Test Plans")}, then open this page again.</p>`

export function pageHtml(o: Overview, view: PageView): string {
  const d: Draw = { o, v: view, locale: view.locale ?? "en-US", url: view.workItemUrl, cases: o.suites.some(s => s.cases.length > 0) }
  const alert = view.alert ? `<p class="po-errors" role="alert">${esc(view.alert)}</p>` : ""
  const notes = view.notes.length ? `<ul class="po-notes" role="status">${view.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""
  const body = view.layout === "tabs" ? tabsHtml(d) : summaryHtml(d) + sectionsOf(o).map(id => sectionHtml(d, id)).join("")
  return `<div class="po-screen">${headerHtml(d)}${alert}${notes}${body}</div>${printHtml(d)}`
}

// The go/no-go, what is needed and the plan's description: the top of the page, and the Summary tab.
const summaryHtml = (d: Draw) => gonogoSection(d) + needsSection(d) + aboutSection(d)

// ---- Small pieces ----

const link = (url: string, text: string) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`

// Where the plan, a suite, a build and a result open in Azure DevOps, under the project's address.
export const PATHS = {
  plans: () => "_testPlans/execute",
  plan: (planId: number) => `_testPlans/execute?planId=${planId}`,
  suite: (planId: number, suiteId: number) => `_testPlans/execute?planId=${planId}&suiteId=${suiteId}`,
  build: (buildId: number) => `_build/results?buildId=${buildId}`,
  result: (runId: number, resultId: number) => `_testManagement/runs?_a=resultSummary&runId=${runId}&resultId=${resultId}`,
}

// A link into the project, or the words alone when the page has no address for it.
const projectLink = (project: string | undefined, path: string, text: string) => (project ? link(`${project}${path}`, text) : esc(text))

const who = (person: Person | null) =>
  person ? `<span class="po-who"><span class="po-hidden">Owner: </span>${esc(person.name)}</span>` : `<span class="po-who po-nobody">No owner</span>`

const numCell = (n: number) => `<td class="po-num${n ? "" : " po-zero"}">${n}</td>`

const countCells = (c: Counts) => [c.passed, c.failed, c.blocked, c.notRun, c.notApplicable].map(numCell).join("")

const COUNT_HEADS = ["Passed", "Failed", "Blocked", "Not run", "Not applicable"].map(h => `<th scope="col" class="po-num">${h}</th>`).join("")

const table = (head: string, rows: string[], cls = "") =>
  `<div class="po-scroll"><table class="po-table${cls ? ` ${cls}` : ""}"><thead><tr>${head}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`

const heads = (...names: string[]) => names.map(n => `<th scope="col">${n}</th>`).join("")

const empty = (text: string) => `<p class="po-empty">${text}</p>`

// An outcome's words: its own name when it has one, such as Inconclusive, or else the one of the five.
const outcomeWords = (outcome: Outcome, name?: string) => esc(name ?? OUTCOME_WORDS[outcome])
const outcomeTag = (outcome: Outcome, name?: string) => `<span class="po-tag"><span class="po-swatch ${OUTCOME_CLASS[outcome]}"></span>${outcomeWords(outcome, name)}</span>`

const ICON_PATHS = { yes: "M4.6 8.4l2.2 2.2 4.6-4.9", no: "M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8", closed: "M4.8 8h6.4" }

const mark = (kind: keyof typeof ICON_PATHS) =>
  `<svg class="po-icon po-icon-${kind}" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="8"/><path d="${ICON_PATHS[kind]}"/></svg>`

const icon = (yes: boolean) => mark(yes ? "yes" : "no")

// A section under its heading, which may be hidden from sight and kept for a screen reader.
const section = (id: string, title: string, body: string, hideTitle = false) =>
  `<section class="po-section" id="po-s-${id}" aria-labelledby="po-h-${id}"><h2 id="po-h-${id}"${hideTitle ? ' class="po-hidden"' : ""}>${title}</h2>${body}</section>`

// A configuration by the name the page shows, with its whole name on hover when that differs.
const configuration = (raw: string) => {
  const name = configurationName(raw)
  return name === raw ? esc(raw) : `<span title="${esc(raw)}">${esc(name)}</span>`
}

const severityWords = (severity: number | null) => (severity === null ? "No severity" : `Severity ${severity}`)

// A Bug read before 2.4.0 has no priority field, and shows as having none.
const priorityWords = (priority: number | null | undefined) => (priority === null || priority === undefined ? "No priority" : `Priority ${priority}`)

// The criteria not met first, then those met, each in the order of the settings.
const unmetFirst = (criteria: readonly CriterionResult[]) => [...criteria.filter(c => !c.met), ...criteria.filter(c => c.met)]

// The days since the plan's end date, or 0 when it has not passed or there is none.
const daysPast = (plan: PlanInfo, today: string) => (plan.endDate ? Math.max(0, -daysBetween(today, plan.endDate)) : 0)

// "Mon 11/23 to Fri 12/11 CST, 8 days left." On the screen a chip beside the verdict counts the days
// past the end, so with a chip the line gives only the dates, as it does for a closed plan.
export function datesWords(plan: PlanInfo, today: string, locale: string, timeZone: string | undefined, chip = false): string {
  const { startDate: start, endDate: end } = plan
  if (!start && !end) return "The plan has no start or end date."
  if (!end) return `From ${zonedDayWords(start!, locale, timeZone)}, with no end date.`
  const left = daysBetween(today, end)
  const dates = start ? zonedSpanWords(start, end, locale, timeZone) : `Ends ${zonedDayWords(end, locale, timeZone)}`
  if (!plan.active || (left < 0 && chip)) return `${dates}.`
  const standing = left > 0 ? `${plural(left, "day")} left` : left === 0 ? "ending today" : `${plural(-left, "day")} past its end date`
  return `${dates}, ${standing}.`
}

function metaWords(plan: PlanInfo, today: string, locale: string, timeZone: string | undefined, chip = false): string {
  return [
    datesWords(plan, today, locale, timeZone, chip),
    plan.iteration.trim() ? `Iteration ${plan.iteration.trim()}.` : "",
    plan.owner ? `Owner ${plan.owner.name}.` : "",
  ].filter(Boolean).join(" ")
}

// The words in place of the verdict when the team has closed the plan, "Closed Wed 12/2 CST", with the
// end date once it has come, or null while the plan is active.
function closedWords(plan: PlanInfo, today: string, locale: string, timeZone: string | undefined): string | null {
  if (plan.active) return null
  return plan.endDate && plan.endDate <= today ? `Closed ${zonedDayWords(plan.endDate, locale, timeZone)}` : "Closed"
}

// The headline of the plan. Go and No go are what people who signed off decided, so a plan no one has
// decided says only whether it meets its exit criteria, and a Go says how many it does not meet.
function headline(o: Overview): string {
  if (o.gonogo.withheld) return "No verdict"
  const { unmet } = o.criteria
  if (o.decision.decision === "noGo") return "No go"
  if (o.decision.decision === "go") return unmet ? `Go, with ${plural(unmet, "exit criterion", "exit criteria")} not met` : "Go"
  return unmet ? "Exit criteria not met" : "Exit criteria met"
}

// The headline in one line, "Exit criteria not met.", "No go.", "No verdict." or "Closed Wed 12/2 CST.",
// as its heading reads it.
export const verdictLine = (o: Overview, v: PageView) =>
  `${closedWords(o.facts.plan, v.today, v.locale ?? "en-US", v.timeZone) ?? headline(o)}.`

// Who decided the headline and when, or that no one has yet. The criteria not met at the time show only
// when they differ from those not met now. The words for a time come from the caller, since the report
// holds a time together.
export function decisionWords(o: Overview, timeOf: (iso: string) => string): string {
  const { go, noGo, undecided } = o.decision
  const on = (s: Signoff) => { const when = timeOf(s.at); return when ? ` on ${when}` : "" }
  const others = (n: number, decision: Decision) => (n > 0 ? ` ${plural(n, "other")} decided ${DECISION_WORDS[decision]}.` : "")
  const lead = noGo[0] ?? go[0]
  if (lead?.decision) {
    const then = lead.criteria
    const moved = then && (then.unmet !== o.criteria.unmet || then.of !== o.criteria.of)
    return `${lead.name} decided ${DECISION_WORDS[lead.decision]}${on(lead)}${moved ? `, with ${criteriaWords(then)} then` : ""}.` +
      (noGo.length ? others(noGo.length - 1, "noGo") + others(go.length, "go") : others(go.length - 1, "go"))
  }
  const open = o.facts.plan.active && !o.gonogo.withheld
  const [latest] = undecided
  const more = undecided.length - 1
  return [
    open ? "No one has decided Go or No go yet." : "",
    latest ? `${latest.name} signed off${on(latest)}, before a sign-off recorded a decision.` : "",
    more > 0 ? `${plural(more, "more sign-off")} with no decision ${more === 1 ? "stands" : "stand"}.` : "",
  ].filter(Boolean).join(" ")
}

// The verdict for one plan, as the page last drew it.
export interface VerdictSeen {
  plan: number
  line: string
}

// What a screen reader is told when the page is drawn again: the verdict when it changed while the same
// plan stayed open, as after Refresh, and nothing otherwise.
export const verdictNews = (before: VerdictSeen | undefined, now: VerdictSeen) =>
  before && before.plan === now.plan && before.line !== now.line ? now.line : ""

// ---- Header ----

// From this many plans, the header offers a box to find one by name.
export const PLAN_FIND_FROM = 12

// A text folded for a search: lower case, with no accents.
const folded = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()

// The plans whose name holds every word of the query, or whose id the query is.
export function plansMatching(plans: readonly PlanChoice[], query: string): PlanChoice[] {
  const words = folded(query).split(/\s+/).filter(Boolean)
  if (!words.length) return [...plans]
  return plans.filter(p => String(p.id) === query.trim() || words.every(w => folded(p.name).includes(w)))
}

// How many plans the query finds, as one sentence.
export const planMatchWords = (n: number) => (n === 0 ? "No plan matches." : n === 1 ? "1 plan matches." : `${n} plans match.`)

// The picker's options: the plans the query finds, the active ones first and under their own heading
// when some plans are inactive. The plan shown always stays, so the picker never changes it alone.
export function planOptionsHtml(plans: readonly PlanChoice[], shown: { id: number; name: string }, query = ""): string {
  const all = plans.some(p => p.id === shown.id) ? plans : [{ ...shown, active: true }, ...plans]
  const found = new Set(plansMatching(all, query).map(p => p.id))
  const kept = all.filter(p => p.id === shown.id || found.has(p.id))
  const option = (p: PlanChoice) => `<option value="${p.id}"${p.id === shown.id ? " selected" : ""}>${esc(p.name)}</option>`
  if (!all.some(p => !p.active) || !all.some(p => p.active)) return kept.map(option).join("")
  const group = (label: string, list: PlanChoice[]) => (list.length ? `<optgroup label="${label}">${list.map(option).join("")}</optgroup>` : "")
  return group("Active plans", kept.filter(p => p.active)) + group("Inactive plans", kept.filter(p => !p.active))
}

function headerHtml(d: Draw): string {
  const { o, v } = d
  const plan = o.facts.plan
  const finding = v.plans.length >= PLAN_FIND_FROM
  const query = finding ? v.planFind ?? "" : ""
  const find = finding
    ? `<input type="search" class="po-find" data-plan-find aria-label="Find a test plan" aria-controls="po-plan" placeholder="Find a plan" autocomplete="off"${query ? ` value="${esc(query)}"` : ""}>` +
      `<span class="po-hidden" id="po-plan-count" role="status">${query.trim() ? planMatchWords(plansMatching(v.plans, query).length) : ""}</span>`
    : ""
  const layout = (value: string, label: string) => `<button type="button" data-layout="${value}" aria-pressed="${v.layout === value}">${label}</button>`
  return `<header class="po-header"><h1 class="po-title">Test Plan Overview</h1>` +
    `${find}<select id="po-plan" data-plan aria-label="Test plan">${planOptionsHtml(v.plans, plan, query)}</select>` +
    (v.projectUrl ? link(`${v.projectUrl}${PATHS.plan(plan.id)}`, "Open in Test Plans") : "") +
    `<div class="po-toggle" role="group" aria-label="Layout">${layout("page", "One page")}${layout("tabs", "Tabs")}</div>` +
    `<div class="po-head-tools"><span class="po-read" id="po-read-at" role="status">${v.readAt ? `As of ${esc(timeWords(v.readAt, d.locale, v.timeZone))}` : ""}</span>` +
    `<button type="button" data-action="refresh">Refresh</button>` +
    `<button type="button" data-action="export-report" title="Download a .docx file of the plan as the page last read it">Word report</button>` +
    `<button type="button" data-action="export-workbook" title="Download an .xlsx file of the plan as the page last read it">Excel workbook</button>` +
    `<button type="button" data-action="edit">Exit criteria</button></div></header>`
}

// ---- The go/no-go ----

// "a", "a and b", "a, b and c".
const listWords = (items: readonly string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`)

const filterButton = (outcome: string, title: string, words: string) =>
  `<button type="button" class="po-linkish" data-action="filter" data-outcome="${outcome}" title="${title}">${words}</button>`

// An unmet criterion's result, linked to its cause: the Bugs that hold, by link, or a button that shows
// the cases with the outcome it counts.
function actualHtml(c: CriterionResult, d: Draw): string {
  const words = esc(c.actual)
  if (c.met) return words
  const k = c.criterion
  if (k.kind === "openBugs") {
    const rows = d.o.holding.filter(r => holdsGoLive(r.bug, holdingOf(k)))
    if (!rows.length) return words
    const links = rows.slice(0, 3).map(r =>
      `<a href="${esc(d.url(r.bug.id))}" target="_blank" rel="noopener noreferrer" title="${esc(r.bug.title)}">${esc(bugName(r.bug))}</a>`)
    const more = rows.length - links.length
    return `${esc(c.actual.replace(/\.$/, ""))}: ${more ? `${links.join(", ")} and ${more} more, listed under What is needed` : listWords(links)}.`
  }
  // A plan with no point that applies has no case to show for points not run.
  if (!d.cases || (k.kind === "notRun" && d.o.counts.notRun === 0)) return words
  if (k.kind === "passRate") return filterButton("any", "Show every case, failed first", words)
  if (k.kind === "waiting") return filterButton("waiting", "Show the cases with an outcome waiting for review", words)
  return filterButton(k.kind, "Show the cases with this outcome", words)
}

// A criterion's result first and its rule under it. The icon says met or not, and a screen reader hears
// it in words.
function criterionHtml(c: CriterionResult, d: Draw): string {
  return `<li class="${c.met ? "po-met" : "po-unmet"}">${icon(c.met)}<div class="po-criterion">` +
    `<div class="po-actual"><span class="po-hidden">${c.met ? "Met" : "Not met"}: </span>${actualHtml(c, d)}</div>` +
    `<div class="po-rule">${esc(c.rule)}</div></div></li>`
}

// How many outcomes wait for review, as a paragraph, with how one leaves the count unless the rule is
// left out, or nothing when none does.
// The note under the pass bar on why the rate can differ from the Progress report.
const notRunRateHtml = (o: Overview) => {
  const words = notRunRateWords(o.counts)
  return words ? `<p class="po-rate">${esc(words)}</p>` : ""
}

// Under the bar, the points not run split by the reason on their case, or nothing when every point
// has run.
const reasonsLineHtml = (o: Overview) => {
  const words = reasonsWords(o.reasons)
  return words ? `<p class="po-reasons">${esc(words)}</p>` : ""
}

function reviewHtml(o: Overview, className = "", rule = true): string {
  const words = reviewWords(o.review)
  return words ? `<p${className ? ` class="${className}"` : ""}>${esc(words)}${rule ? ` ${REVIEW_RULE}` : ""}</p>` : ""
}

// How many comments say "pending my review" in a form the page does not count, as a paragraph, or
// nothing when none does.
function uncountedHtml(o: Overview, className = ""): string {
  const words = uncountedWords(o.uncounted)
  return words ? `<p${className ? ` class="${className}"` : ""}>${esc(words)}</p>` : ""
}

// The most outcomes waiting for review the band lists one by one.
const WAITING_LISTED = 10

// The most work items a warning names one by one before it counts the rest.
const IDS_LISTED = 10

// Work item ids, each drawn by the function given, as a list in words: ten of them and a count of the
// rest.
function idsWords(ids: readonly number[], drawId: (id: number) => string): string {
  const listed = ids.slice(0, IDS_LISTED).map(drawId)
  const rest = ids.length - listed.length
  return rest > 0 ? `${listed.join(", ")} and ${rest} more` : listWords(listed)
}

// The work items this plan names that the page could not read, each drawn by the function given, as
// two sentences, or nothing when it read every one. Any of them may be a Bug the verdict leaves out.
export function unreadWords(ids: readonly number[] | undefined, drawId: (id: number) => string): string {
  if (!ids?.length) return ""
  if (ids.length === 1) {
    return `The page could not read work item ${drawId(ids[0])}, which this plan names, so the verdict may leave out a Bug. ` +
      "It may have been deleted, or your account may not have permission to read it."
  }
  return `The page could not read ${ids.length} work items this plan names, so the verdict may leave out a Bug: ` +
    `${idsWords(ids, drawId)}. They may have been deleted, or your account may not have permission to read them.`
}

// The Bugs under test that would not meet the exit criteria and that a failing case tests, each drawn by the
// function given, as two sentences, or nothing when there are none. No result of this plan is
// associated with them, so the verdict leaves them out.
function linkedWords(bugs: readonly Bug[], drawId: (id: number) => string): string {
  const ids = bugs.map(b => b.id)
  if (!ids.length) return ""
  if (ids.length === 1) {
    return `${esc(bugs[0].type || "Bug")} ${drawId(ids[0])} would not meet the exit criteria and is tested by a case that fails, but no result of this plan is associated with it, so the verdict leaves it out. ` +
      "Associate it with a failed result to count it."
  }
  return `${ids.length} Bugs would not meet the exit criteria and are tested by a case that fails, but no result of this plan is associated with them, so the verdict leaves them out: ` +
    `${idsWords(ids, drawId)}. Associate one with a failed result to count it.`
}

// The unread work items in the band, each linked, so a viewer can try to open it.
function unreadHtml(d: Draw): string {
  const words = unreadWords(d.o.facts.unread, id => link(d.url(id), String(id)))
  return words ? `<p class="po-unread">${words}</p>` : ""
}

// The Bugs the verdict leaves out that a failing case tests, in the band, each linked.
function linkedHtml(d: Draw): string {
  const words = linkedWords(d.o.linkedToFailing, id => link(d.url(id), String(id)))
  return words ? `<p class="po-linked">${words}</p>` : ""
}

// Under the line, each outcome waiting for review with its case linked, or past ten a button that
// shows their cases.
function waitingHtml(d: Draw): string {
  const { o } = d
  if (!o.waiting.length) return ""
  if (o.waiting.length > WAITING_LISTED) return d.cases ? `<p class="po-review-more">${filterButton("waiting", "Show the cases with an outcome waiting for review", "Show their cases")}</p>` : ""
  const many = o.configurations.length > 1
  const items = o.waiting.map(w => `<li>${link(d.url(w.caseId), w.title)}${many ? ` on ${configuration(w.configuration)}` : ""}, ${outcomeWords(w.outcome, w.outcomeName).toLowerCase()}</li>`)
  return `<ul class="po-waiting">${items.join("")}</ul>`
}

// Under the headline, who decided and when, with a button to the Sign-off section.
function decisionHtml(d: Draw): string {
  const words = decisionWords(d.o, iso => timeWords(iso, d.locale, d.v.timeZone))
  if (!words) return ""
  const standing = d.o.facts.signoffs.filter(stands).length
  const see = standing === 0 ? "Open Sign-off" : standing === 1 ? "See the sign-off" : "See the sign-offs"
  return `<p class="po-signed">${esc(words)} <button type="button" class="po-linkish" data-action="section" data-section="signoff">${see}</button></p>`
}

// A band with the headline, who decided it, the plan's dates and a chip when its end
// has passed, beside the pass line, the bar and how many outcomes wait for review, and under it the
// criteria, the unmet ones first. A Go with criteria not met takes the color of a warning. A plan its
// team has closed shows that in place of the headline and has
// no chip, its criteria as they stood. When the page cannot read the criteria it says why in place of
// them, with no verdict. In the tab view the tab names the section, so its heading is kept only for a
// screen reader.
function gonogoSection(d: Draw): string {
  const { o, v, locale } = d
  const plan = o.facts.plan
  const { decision } = o.decision
  // A yes is a Go, or criteria met on a plan no one has decided.
  const yes = decision === null ? o.criteria.unmet === 0 : decision === "go"
  const tone = !yes ? "po-nogo" : o.criteria.unmet ? "po-excepted" : "po-go"
  const closed = closedWords(plan, v.today, locale, v.timeZone)
  const past = closed ? 0 : daysPast(plan, v.today)
  const chip = past ? `<span class="po-chip">${plural(past, "day")} past end</span>` : ""
  const criteria = unmetFirst(o.gonogo.criteria)
  const withheld = o.gonogo.withheld
  const verdict = closed ? `${mark("closed")}<span>${closed}</span>`
    : `${withheld ? mark("closed") : icon(yes)}<span>${headline(o)}</span>`
  const band = `<div class="po-band ${closed ? "po-closed" : withheld ? "po-withheld" : tone}">` +
    `<div class="po-decision"><h3 class="po-verdict">${verdict}${chip}</h3>${decisionHtml(d)}` +
    `<p class="po-meta">${esc(metaWords(plan, v.today, locale, v.timeZone, true))}</p>${currentRoundHtml(d)}</div>` +
    `<div class="po-facts"><p class="po-pass">${passWords(o.counts, o.passPercent)}</p>${outcomeBar(o.counts, d.cases)}${reasonsLineHtml(o)}${notRunRateHtml(o)}${reviewHtml(o, "po-review")}${waitingHtml(d)}${uncountedHtml(o, "po-review")}${unreadHtml(d)}${linkedHtml(d)}</div></div>`
  const untested = o.gonogo.untested
    ? `<li class="po-unmet">${icon(false)}<div class="po-criterion"><div class="po-actual"><span class="po-hidden">Not met: </span>${esc(o.gonogo.untested)}</div>` +
      `<div class="po-rule">${UNTESTED_RULE}</div></div></li>`
    : ""
  const list = withheld ? `<p class="po-withheld-why">${esc(withheld)}</p>`
    : criteria.length || untested ? `<ul class="po-criteria">${untested}${criteria.map(c => criterionHtml(c, d)).join("")}</ul>` : ""
  return section("gonogo", "Go/no-go", band + list, v.layout === "tabs")
}

// The plan's description, made safe, closed until the viewer opens it: a team keeps there the
// context of the plan, which does not change from day to day.
function aboutSection(d: Draw): string {
  const description = safeHtml(d.o.facts.plan.description)
  const open = d.v.open?.includes("about") ? " open" : ""
  const body = description ? `<div class="po-description">${description}</div>` : empty("The plan has no description yet.")
  return `<section class="po-section" id="po-s-about" aria-label="About this plan">` +
    `<details class="po-details po-about" data-keep="about"${open}><summary>About this plan</summary>${body}</details></section>`
}

// ---- The band of what is needed ----

const item = (main: string, subs: string[], owners: (Person | null)[]) => {
  const seen = new Set<string>()
  const unique = owners.filter(p => {
    const key = p ? `n:${p.name}` : "none"
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  return `<li><div class="po-what"><div class="po-item">${main}</div>${subs.map(s => `<div class="po-sub">${s}</div>`).join("")}</div>` +
    `<div class="po-owners">${unique.map(who).join("")}</div></li>`
}

// A Bug by its own work item type and id, such as Issue 68 in a project whose Bug category holds Issue.
const bugName = (b: { id: number; type?: string }) => `${b.type || "Bug"} ${b.id}`

// The work item linked to the plan that a Bug is a child of, by its type and id.
const parentWords = (d: Draw, id: number) => `${d.o.facts.tasks.find(t => t.id === id)?.type || "Work item"} ${id}`

function holdingItem(row: BugRow, d: Draw): string {
  const b = row.bug
  const facts = [
    esc(bugName(b)),
    severityWords(b.severity).toLowerCase(),
    priorityWords(b.priority).toLowerCase(),
    esc(b.state),
    b.targetDate ? `target ${zonedDayWords(b.targetDate, d.locale, d.v.timeZone)}` : "",
    row.held ? `${plural(row.held, "case")} failed or blocked` : "",
    row.earlierPassing ? `${plural(row.earlierPassing, "case")} failed in an earlier round and ${row.earlierPassing === 1 ? "passes" : "pass"} now` : "",
    b.under === null ? "" : `under ${esc(parentWords(d, b.under))}`,
  ].filter(Boolean)
  return item(link(d.url(b.id), b.title), [facts.join(", ")], [b.assignedTo])
}

const bugRefs = (bugs: readonly Bug[], d: Draw) => bugs.map(b => link(d.url(b.id), bugName(b))).join(", ")

function retestItem(row: RetestRow, d: Draw): string {
  const ready = `${bugRefs(row.bugs, d)} ${row.bugs.length === 1 ? "is" : "are"} ${esc(d.o.settings.readyForRetest)}`
  return item(link(d.url(row.caseId), row.title), [`${configuration(row.configuration)}, ${outcomeWords(row.outcome, row.outcomeName).toLowerCase()}. ${ready}.`], [row.owner])
}

function waitsWords(w: WaitsOn, d: Draw): string {
  if (w.kind === "bug") {
    const closed = isClosed(w.bug) ? `, now ${esc(w.bug.state)}, so the case needs a rerun` : ""
    return `Waits on ${link(d.url(w.bug.id), bugName(w.bug))}, ${esc(w.bug.title)}${closed}`
  }
  if (w.kind === "note") return `Note: ${esc(w.text)}`
  return "No Bug or comment of its latest result says what it waits on"
}

function blockedItem(row: BlockedRow, d: Draw): string {
  return item(link(d.url(row.caseId), row.title), [configuration(row.configuration), ...row.waitsOn.map(w => waitsWords(w, d))], row.waitsOn.map(w => w.owner))
}

// A list of the band: its first few items, its whole count, and a button that opens the section that
// lists every one. With no items it shows the HTML given for none.
function needsGroup<T>(d: Draw, title: string, rows: readonly T[], drawItem: (row: T, d: Draw) => string, none: string, section: SectionId): string {
  const badge = rows.length ? ` <span class="po-badge">${rows.length}</span>` : ""
  if (!rows.length) return `<div class="po-need"><h3>${title}${badge}</h3>${none}</div>`
  const where = `${d.v.layout === "tabs" ? "on the" : "in the"} ${SECTIONS.find(s => s.id === section)!.title} ${d.v.layout === "tabs" ? "tab" : "section"}`
  const more = rows.length > NEEDS_SHOWN
    ? `<p class="po-more">The first ${NEEDS_SHOWN} of ${rows.length} are shown. ` +
      `<button type="button" class="po-linkish" data-action="section" data-section="${section}">See all ${rows.length} ${where}</button></p>`
    : ""
  return `<div class="po-need"><h3>${title}${badge}</h3><ul class="po-list">${rows.slice(0, NEEDS_SHOWN).map(r => drawItem(r, d)).join("")}</ul>${more}</div>`
}

function needsSection(d: Draw): string {
  const { o } = d
  const body = `<div class="po-needs">` +
    needsGroup(d, "Bugs that do not meet the exit criteria", o.holding, holdingItem, empty("No Bug fails the exit criteria."), "bugs") +
    needsGroup(d, "Blocked cases", o.blocked, blockedItem, empty("No case is blocked."), "blocked") +
    needsGroup(d, "Retest queue", o.retest, retestItem, noRetest(o), "retest") +
    "</div>"
  return section("needs", "What is needed", body)
}

// ---- The sections ----

function sectionHtml(d: Draw, id: SectionId): string {
  const title = SECTIONS.find(s => s.id === id)!.title
  return section(id, title, SECTION_BODIES[id](d))
}

const SECTION_BODIES: Record<SectionId, (d: Draw) => string> = {
  outcomes: outcomesBody,
  rounds: roundsBody,
  trend: trendBody,
  bugs: bugsBody,
  retest: retestBody,
  blocked: blockedBody,
  linked: linkedBody,
  since: sinceBody,
  builds: buildsBody,
  signoff: signoffBody,
}

const depthClass = (depth: number) => `po-d${Math.min(depth, 7)}`

const runsWords = (runs: { passed: number; of: number }) => (runs.of === 0 ? "Not run yet" : `${runs.passed} of ${plural(runs.of, "run")} passed`)

function outcomesBody(d: Draw): string {
  const { o } = d
  if (!o.suites.length) return empty("The plan has no suites yet.")
  const totals = suiteTotals(o.suites)
  const suiteRowsHtml = o.suites.map((s, i) => {
    const requirement = s.requirementId !== null ? ` <span class="po-req">${link(d.url(s.requirementId), `Requirement ${s.requirementId}`)}</span>` : ""
    return `<tr><th scope="row" class="${depthClass(s.depth)}">${projectLink(d.v.projectUrl, PATHS.suite(o.facts.plan.id, s.id), s.name)}${requirement}</th>${countCells(totals[i])}<td class="po-barcell">${miniBar(totals[i])}</td></tr>`
  })
  const suites = table(`<th scope="col">Suite</th>${COUNT_HEADS}<th scope="col"><span class="po-hidden">Outcomes as a bar</span></th>`, suiteRowsHtml)
  const cases = o.suites.some(s => s.cases.length) ? casesHtml(d) : ""
  return `<p class="po-intro">Points by suite, each suite with the suites under it. A run counts when it passed, failed or was blocked.</p>${suites}${reasonsTable(d)}${cases}`
}

// The points not run by the reason on their case, "No reason recorded" first, each with its cases in
// the plan's order, or nothing when every point has run.
function reasonsTable(d: Draw): string {
  const groups = d.o.reasons
  if (!groups.length) return ""
  const rows = groups.map(g => `<tr><th scope="row">${esc(g.reason ?? NO_REASON)}</th>${numCell(g.points)}<td class="po-bugcases">${caseList(d, g.cases)}</td></tr>`)
  return `<h3>Points not run, by reason</h3><p class="po-intro">${esc('Each point not run, by the reason that a tag in the form "Not run: <reason>" on its case gives.')}</p>` +
    table(heads("Reason") + NUM_HEADS("Points") + heads("Cases"), rows, "po-reasons-table")
}

// A case's runs, in each round when the plan has rounds, and the button that opens the list of its
// results when it has any outside roll-up runs.
function runsCell(o: Overview, c: CaseRow, key: string, open: boolean): string {
  const results = o.caseResults.get(c.caseId) ?? []
  const split = o.rounds.by === "none" ? [] : runsByRound(results, o.rounds)
  const words = split.length ? split.map(r => `${r.round === null ? "No round" : `Round ${r.round}`}: ${runsWords(r)}`).join("<br>") : runsWords(c.runs)
  const button = results.some(r => !o.rounds.aside.has(r.runId))
    ? `<br><button type="button" class="po-linkish" data-action="case-runs" data-case="${key}" aria-expanded="${open}"${open ? ` aria-controls="po-runs-${key}"` : ""}>` +
      `${open ? "Hide" : "Show"} results<span class="po-hidden"> of case ${c.caseId}</span></button>`
    : ""
  return `<td class="po-nowrap">${words}${button}</td>`
}

// Who decided a result: the judge its comment names while the outcome waits for review, else the
// account that last changed it, else the tester who ran it, with a mark while it waits for review.
function decidedCell(r: Result): string {
  const judge = judgeOf(r.comment)
  const name = judge ? judge.charAt(0).toUpperCase() + judge.slice(1) : (r.lastUpdatedBy ?? r.runBy)?.name
  const waiting = isPendingReview(r.comment) ? '<br><span class="po-muted">Waiting for review</span>' : ""
  return name ? `<td>${esc(name)}${waiting}</td>` : `<td class="po-muted">Not recorded${waiting}</td>`
}

const filesCell = (n: number | null | undefined) =>
  n === undefined ? '<td class="po-num po-muted">Reading</td>' : n === null ? '<td class="po-num po-muted">Could not be read</td>' : numCell(n)

// The type of each work item a result can name, by id, so a link says Bug or Issue.
function itemTypes(o: Overview): Map<number, string> {
  const types = new Map<number, string>()
  for (const b of [...o.facts.bugs, ...o.facts.underTest]) types.set(b.id, b.type ?? "Bug")
  for (const item of o.facts.others ?? []) types.set(item.id, item.type)
  return types
}

// The results of an open case, oldest first, outside roll-up runs, each with its round when the plan
// has rounds, its run, its time, its outcome, who decided it, its Bugs and its attached files.
function resultsRow(o: Overview, caseId: number, worst: Outcome, key: string, url: (id: number) => string, project: string | undefined, view: CaseRunsView, types: Map<number, string>): string {
  const all = o.caseResults.get(caseId) ?? []
  const shown = all.filter(r => !o.rounds.aside.has(r.runId))
  const rolledUp = all.length - shown.length
  const rounds = o.rounds.by !== "none"
  const head = (rounds ? heads("Round") : "") + heads("Run", "Date", "Outcome", "Decided by", "Bugs") + '<th scope="col" class="po-num">Files</th>'
  const rows = shown.map(r => {
    const round = o.rounds.of.get(r.runId)
    const roundCell = rounds ? `<td>${round === undefined ? "No round" : `Round ${round}`}</td>` : ""
    const run = projectLink(project, PATHS.result(r.runId, r.id), r.runName || `Run ${r.runId}`)
    const bugs = r.bugIds.length ? `<td>${r.bugIds.map(id => link(url(id), `${types.get(id) ?? "Work item"} ${id}`)).join(", ")}</td>` : '<td class="po-muted">None</td>'
    return `<tr>${roundCell}<td>${run}</td><td>${esc(timeWords(r.completed, view.locale, view.timeZone))}</td><td>${outcomeTag(r.outcome, r.outcomeName)}</td>` +
      `${decidedCell(r)}${bugs}${filesCell(view.files?.get(resultKey(r)))}</tr>`
  })
  const note = rolledUp ? `<p class="po-intro">This list leaves out ${rolledUp === 1 ? "1 result of a roll-up run" : `${rolledUp} results of roll-up runs`}.</p>` : ""
  return `<tr class="po-case-runs po-row-${worst}" id="po-runs-${key}"><td colspan="9"><table class="po-table po-results-table"><caption class="po-hidden">Each result of case ${caseId}</caption>` +
    `<thead><tr>${head}</tr></thead><tbody>${rows.join("")}</tbody></table>${note}</td></tr>`
}

// Every case of every suite in the plan's order, with its worst outcome, its counts and its runs,
// found and sorted as the viewer asks, and the results of each case the viewer opened. The hub draws it again alone as the
// viewer types, so the box keeps its focus.
export function caseTable(o: Overview, filter: CaseFilter, url: (id: number) => string, project?: string, runs: CaseRunsView = {}): { words: string; html: string } {
  const all = inPlanOrder(o.suites).flatMap(s => s.cases.map(c => ({ c, suite: s.name, suiteId: s.id, worst: worstOf(c.counts) })))
  const words = filter.text.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const waiting = new Set(o.waiting.map(w => `${w.suiteId} ${w.caseId}`))
  const shown = all.filter(({ c, suite, suiteId }) => {
    if (filter.outcome === "waiting") {
      if (!waiting.has(`${suiteId} ${c.caseId}`)) return false
    } else if (filter.outcome !== "any" && c.counts[filter.outcome] === 0) return false
    const hay = `${c.title} ${c.caseId} ${suite}`.toLowerCase()
    return words.every(w => hay.includes(w))
  })
  if (filter.sort === "worst") shown.sort((a, b) => WORST_FIRST.indexOf(a.worst) - WORST_FIRST.indexOf(b.worst))
  else if (filter.sort === "title") shown.sort((a, b) => a.c.title.localeCompare(b.c.title) || a.c.caseId - b.c.caseId)
  const sortedBy = (sort: CaseSort, title: string) =>
    `<th scope="col"${filter.sort === sort ? ` aria-sort="${sort === "worst" ? "descending" : "ascending"}"` : ""}>${title}</th>`
  const head = sortedBy("worst", "Outcome") + sortedBy("title", "Case") + sortedBy("suite", "Suite") + COUNT_HEADS + heads("Runs")
  const open = new Set(runs.open ?? [])
  const types = open.size ? itemTypes(o) : new Map<number, string>()
  const reasons = o.facts.notRunReasons ?? new Map<number, string>()
  // Under a case whose worst outcome is not run, the reason on the case.
  const reason = (caseId: number, worst: Outcome) => (worst === "notRun"
    ? `<div class="po-reason"><span class="po-hidden">Why not run: </span>${esc(reasons.get(caseId) ?? NO_REASON)}</div>` : "")
  const rows = shown.length
    ? shown.map(({ c, suite, suiteId, worst }) => {
      const key = caseKey(suiteId, c.caseId)
      const opened = open.has(key) && (o.caseResults.get(c.caseId) ?? []).some(r => !o.rounds.aside.has(r.runId))
      return `<tr class="po-row-${worst}"><td>${outcomeTag(worst)}</td><th scope="row">${link(url(c.caseId), c.title)} <span class="po-id">${c.caseId}</span>${reason(c.caseId, worst)}</th>` +
        `<td>${projectLink(project, PATHS.suite(o.facts.plan.id, suiteId), suite)}</td>${countCells(c.counts)}${runsCell(o, c, key, opened)}</tr>` +
        (opened ? resultsRow(o, c.caseId, worst, key, url, project, runs, types) : "")
    }).join("")
    : `<tr><td colspan="9" class="po-empty">No case matches.</td></tr>`
  return {
    words: `Showing ${shown.length} of ${plural(all.length, "case")}.`,
    html: `<table class="po-table po-cases-table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`,
  }
}

function casesHtml(d: Draw): string {
  const filter = d.v.cases ?? ANY_CASE
  const t = caseTable(d.o, filter, d.url, d.v.projectUrl, { open: d.v.casesOpen, files: d.v.files, locale: d.locale, timeZone: d.v.timeZone })
  const option = (value: string, text: string, chosen: string) => `<option value="${value}"${value === chosen ? " selected" : ""}>${text}</option>`
  const waiting = d.o.waiting.length || filter.outcome === "waiting" ? option("waiting", "Waiting for review", filter.outcome) : ""
  const outcomes = option("any", "Any outcome", filter.outcome) + WORST_FIRST.map(o => option(o, OUTCOME_WORDS[o], filter.outcome)).join("") + waiting
  const sorts = option("worst", "Failed first", filter.sort) + option("suite", "Suite order", filter.sort) + option("title", "Title", filter.sort)
  const open = d.v.open?.includes("cases") ? " open" : ""
  return `<details class="po-details" data-keep="cases"${open}><summary>Show each case and its runs</summary>` +
    `<div class="po-filters" role="group" aria-label="Find and sort the cases">` +
    `<label class="po-filter">Find a case <input type="search" data-cases="text" value="${esc(filter.text)}" placeholder="Title, id or suite" autocomplete="off"></label>` +
    `<label class="po-filter">Outcome <select data-cases="outcome">${outcomes}</select></label>` +
    `<label class="po-filter">Sort <select data-cases="sort">${sorts}</select></label></div>` +
    `<p class="po-shown" id="po-cases-shown" role="status">${esc(t.words)}</p>` +
    `<div class="po-tablebox" id="po-cases-box" tabindex="0" role="region" aria-label="Cases">${t.html}</div></details>`
}

// The trend chart alone at a given width, so the hub can draw it again to fit its room.
export const trendFigure = (o: Overview, locale: string, timeZone: string | undefined, width = TREND_WIDTH): string =>
  o.facts.trend ? trendChart(o.facts.trend, o.forecast, o.facts.plan.endDate, locale, timeZone, width) : ""

function trendBody(d: Draw): string {
  const { o, v, locale } = d
  const days = o.facts.trend
  if (days === null) return empty("Analytics could not be read, so the trend is not shown.")
  if (days.length === 0) return empty("Analytics has no daily snapshot of this plan yet.")
  if (days.length === 1) return empty("The trend needs snapshots from two days to draw a line.")
  const end = o.facts.plan.endDate
  const f = o.forecast
  const words = f
    ? `At the pace of the last 7 days, ${f.passed} of ${f.applicable} applicable points pass by ${zonedDayWords(f.date, locale, v.timeZone)}.`
    : end
      ? "The plan's end date has passed, so there is no forecast."
      : "The plan has no end date, so there is no forecast."
  return `<p class="po-intro">${words} Analytics counts each day in the organization's time zone.</p>${trendLegend(f !== null)}` +
    `<div class="po-chart">${trendFigure(o, locale, v.timeZone)}</div>${trendTable(days, locale)}`
}

// A Bug's cases, or the cases of a reason not run, one to a line, and past three behind a count that
// opens, so a long list does not stretch the row. When the plan has more than one configuration, a case
// names those it found the Bug on, or those of its points not run.
function caseList(d: Draw, cases: BugRow["cases"]): string {
  if (cases.length === 0) return `<span class="po-muted">No case</span>`
  const many = d.o.configurations.length > 1
  const on = (configs: readonly string[]) => (many && configs.length ? ` on ${listWords(configs.map(configuration))}` : "")
  const list = `<ul class="po-cases">${cases.map(c => `<li>${link(d.url(c.caseId), c.title)}${on(c.configurations)}</li>`).join("")}</ul>`
  return cases.length > 3 ? `<details class="po-more"><summary>${plural(cases.length, "case")}</summary>${list}</details>` : list
}

// One Bug's row, with the button that opens its gap. The Exit criteria column is left out of the
// Bugs under test, since none of them counts toward the criteria.
function bugRow(d: Draw, r: BugRow, counted: boolean, earlier: boolean, open: boolean): string {
  const b = r.bug
  const under = b.under === null ? "" : `<div class="po-under">Under ${link(d.url(b.under), parentWords(d, b.under))}</div>`
  const button = `<div><button type="button" class="po-linkish" data-action="bug-gap" data-bug="${b.id}" aria-expanded="${open}"${open ? ` aria-controls="po-gap-${b.id}"` : ""}>` +
    `${open ? "Hide" : "Show"} the gap<span class="po-hidden"> of ${esc(b.type ?? "Bug")} ${b.id}</span></button></div>`
  return `<tr><td class="po-bugtitle">${link(d.url(b.id), b.title)} <span class="po-id">${b.id}</span>${under}${button}</td>` +
    `<td class="po-nowrap">${severityWords(b.severity)}</td><td class="po-nowrap">${priorityWords(b.priority)}</td><td>${esc(b.state)}</td><td class="po-nowrap">${b.assignedTo ? esc(b.assignedTo.name) : `<span class="po-muted">No one</span>`}</td>` +
    `<td class="po-nowrap">${b.targetDate ? zonedDayWords(b.targetDate, d.locale, d.v.timeZone) : `<span class="po-muted">No target date</span>`}</td>` +
    (counted ? `<td class="po-nowrap">${r.holds ? `<span class="po-holds">${icon(false)}<span>Not met</span></span>` : `<span class="po-muted">Met</span>`}</td>` : "") +
    `${numCell(r.held)}${earlier ? numCell(r.earlierPassing) : ""}<td class="po-bugcases">${caseList(d, r.cases)}</td></tr>`
}

// What an open Bug's row shows under it, across every column: when it counts as fixed, from its
// Acceptance Criteria made safe; the cases its counts hold, so the list agrees with them; and what it
// does today, only where a failed result's comment says it, word for word. The page never composes it
// and never proposes a fix.
function gapRow(d: Draw, r: BugRow, span: number): string {
  const fixed = safeHtml(r.bug.acceptanceCriteria)
  const many = d.o.configurations.length > 1
  const on = (configs: readonly string[]) => (many && configs.length ? ` on ${listWords(configs.map(configuration))}` : "")
  const tests = [
    ...r.heldCases.map(c => `<li>${link(d.url(c.caseId), c.title)}${on(c.configurations)}, ${OUTCOME_WORDS[c.outcome].toLowerCase()}</li>`),
    ...r.passingNow.map(c => `<li>${link(d.url(c.caseId), c.title)}${on(c.configurations)}, failed in an earlier round and passes now</li>`),
  ]
  const t = r.today
  const day = t ? zonedDayWords(wallClock(t.completed, d.v.timeZone).slice(0, 10), d.locale, d.v.timeZone) : ""
  const today = t
    ? `<h4>What it does today</h4><blockquote class="po-today">${esc(t.comment)}</blockquote>` +
      `<p class="po-meta">From a failed result of ${link(d.url(t.caseId), t.title)}${on(t.configuration ? [t.configuration] : [])}, ${esc(day)}.</p>`
    : ""
  return `<tr class="po-bug-gap" id="po-gap-${r.bug.id}"><td colspan="${span}"><div class="po-gap">` +
    `<h4>Fixed when</h4>${fixed ? `<div class="po-description">${fixed}</div>` : `<p class="po-muted">${NO_GAP}</p>`}` +
    `<h4>Tests</h4>${tests.length ? `<ul class="po-cases">${tests.join("")}</ul>` : `<p class="po-muted">No case counts under it now.</p>`}` +
    `${today}</div></td></tr>`
}

// The Bugs under test were not found by a result of this plan, so their cases are the cases linked to
// them, and the count says so.
// The Bugs a test found count the cases they failed in an earlier round that pass now, once two
// rounds have results.
function bugTable(d: Draw, rows: readonly BugRow[], found: boolean): string {
  const earlier = found && roundsCompared(d.o.rounds)
  const head = heads("Bug", "Severity", "Priority", "State", "Assigned to", "Target date", ...(found ? ["Exit criteria"] : [])) +
    `<th scope="col" class="po-num">${found ? "Cases failed or blocked" : "Linked cases failed or blocked"}</th>` +
    (earlier ? `<th scope="col" class="po-num">Failed in an earlier round, pass now</th>` : "") + heads(found ? "Cases" : "Linked cases")
  const span = head.match(/<th /g)?.length ?? 1
  return table(head, rows.map(r => {
    const open = d.v.bugsOpen?.includes(r.bug.id) ?? false
    return bugRow(d, r, found, earlier, open) + (open ? gapRow(d, r, span) : "")
  }), "po-bugs-table")
}

// The severities the totals count by: 1 up to the highest a Bug has, so a severity with no Bug still
// reads 0, or only those a Bug has when the scale runs past 10, so the table stays narrow.
function severityColumns(rated: readonly number[]): number[] {
  if (!rated.length) return []
  const low = Math.min(1, ...rated)
  const high = Math.max(...rated)
  return high - low < 10 ? Array.from({ length: high - low + 1 }, (_, i) => low + i) : [...new Set(rated)].sort((a, b) => a - b)
}

// The totals that open the Bugs section: how many Bugs the plan found, open and Closed, how many of the
// open are ready for retest, how many do not meet the exit criteria and how many more are under test;
// then the Bugs found in each state, in the order of the workflow, by severity, or by state alone when
// no Bug has a severity, as in a Basic project. Nothing when the plan found no Bug.
function bugTotals(d: Draw): string {
  const { o } = d
  const found = o.bugs.map(r => r.bug)
  if (!found.length) return ""
  const closed = found.filter(isClosed).length
  const ready = o.settings.readyForRetest.trim()
  const retest = ready ? found.filter(b => !isClosed(b) && sameState(b.state, ready)).length : 0
  const holding = o.holding.length
  const under = o.underTest.length
  const words = [
    `This plan found ${plural(found.length, "Bug")}: ${found.length - closed} open and ${closed} Closed.`,
    retest === 0 ? "" : retest === 1 ? "1 open Bug is ready for retest." : `${retest} open Bugs are ready for retest.`,
    holding === 0 ? "No Bug fails the exit criteria." : holding === 1 ? "1 Bug does not meet the exit criteria." : `${holding} Bugs do not meet the exit criteria.`,
    under === 0 ? "" : under === 1 ? "1 more Bug is under test." : `${under} more Bugs are under test.`,
  ].filter(Boolean).join(" ")
  const rated = found.flatMap(b => (b.severity === null ? [] : [b.severity]))
  const columns: (number | null)[] = rated.length ? [...severityColumns(rated), ...(rated.length < found.length ? [null] : [])] : []
  const cells = (bySeverity: ReadonlyMap<number | null, number>, total: number) => columns.map(c => numCell(bySeverity.get(c) ?? 0)).join("") + numCell(total)
  const all = new Map<number | null, number>()
  for (const b of found) all.set(b.severity, (all.get(b.severity) ?? 0) + 1)
  const rows = bugsByState(found, o.facts.bugStates).map(t => `<tr><th scope="row">${esc(t.state)}</th>${cells(t.bySeverity, t.total)}</tr>`)
  const head = heads("State") + NUM_HEADS(...(columns.length ? [...columns.map(severityWords), "Total"] : ["Bugs"]))
  return `<p class="po-totals">${words}</p><h3>${columns.length ? "By state and severity" : "By state"}</h3>` +
    table(head, [...rows, `<tr class="po-total"><th scope="row">Total</th>${cells(all, found.length)}</tr>`], "po-states-table")
}

function bugsBody(d: Draw): string {
  const { o } = d
  const found = o.bugs.length
    ? `<p class="po-intro">${FOUND_ORDER_WORDS} ${HELD_WORDS}${roundsCompared(o.rounds) ? ` ${EARLIER_WORDS}` : ""}${o.bugs.some(r => r.bug.under !== null) ? " A Bug whose parent is a work item linked to the plan counts as found too." : ""}</p>` +
      bugTable(d, o.bugs, true)
    : empty("No test of this plan has found a Bug.")
  const underTest = o.underTest.length
    ? `<p class="po-intro">Bugs the cases test or relate to, such as a fix delivered as a Bug or a defect found in use. No result of this plan names them. They do not count toward the exit criteria.</p>` +
      bugTable(d, o.underTest, false)
    : empty("No case tests a Bug that this plan did not find.")
  return `${bugTotals(d)}<h3>Found by this plan</h3>${found}<h3>Under test</h3>${underTest}${othersHtml(d)}`
}

function otherRow(d: Draw, r: OtherRow): string {
  const t = r.item
  return `<tr><td class="po-bugtitle">${link(d.url(t.id), t.title)} <span class="po-id">${t.id}</span></td><td>${esc(t.type)}</td><td>${esc(t.state)}</td>` +
    `<td class="po-nowrap">${t.assignedTo ? esc(t.assignedTo.name) : `<span class="po-muted">No one</span>`}</td><td class="po-bugcases">${caseList(d, r.cases)}</td></tr>`
}

// The work items a result names whose type is not a Bug type, such as a custom defect type, which the
// page would otherwise leave out with no word. Nothing when there are none.
function othersHtml(d: Draw): string {
  const { o } = d
  if (!o.others.length) return ""
  return `<h3>Outside the Bug category</h3><p class="po-intro">Work items a result of this plan names whose type is not one of the project's Bug types, ` +
    `such as a custom defect type. They do not count toward the exit criteria.</p>` +
    table(heads("Work item", "Type", "State", "Assigned to", "Cases"), o.others.map(r => otherRow(d, r)), "po-bugs-table")
}

// ---- Rounds ----

const MOVEMENT_WORDS: Record<Movement, string> = {
  newlyFailing: "Newly failing",
  stillFailing: "Still failing",
  newlyBlocked: "Newly blocked",
  stillBlocked: "Still blocked",
  firstRun: "First run",
  notRerun: "Not rerun",
  fixed: "Fixed",
  stillPassing: "Still passing",
}

const EARLIER_WORDS = "A case counts as failed in an earlier round and passing now when each of its points that failed in a round before the current one, with a result that links the Bug, passes now."

export const NO_ROUNDS = 'No run name starts with a round, such as "Round 2:" or "UAT round 2", and the plan\'s owner has not recorded round dates.'

// A round's days in the viewer's time zone, from its first and last moment, as plain text.
function roundDays(row: RoundRow, d: Draw): string {
  if (!row.first) return ""
  const day = (iso: string) => wallClock(iso, d.v.timeZone).slice(0, 10)
  return zonedSpanWords(day(row.first), day(row.last), d.locale, d.v.timeZone)
}

// The current round and its days, under the plan's dates in the band, or nothing when no round has a
// result.
function currentRoundHtml(d: Draw): string {
  const row = d.o.rounds.rows.find(r => r.round === d.o.rounds.current)
  return row ? `<p class="po-meta po-round">${esc(`Round ${row.round}, ${roundDays(row, d)}.`)}</p>` : ""
}

const NUM_HEADS = (...names: string[]) => names.map(h => `<th scope="col" class="po-num">${h}</th>`).join("")

function roundsBody(d: Draw): string {
  const r = d.o.rounds
  const setDates = d.v.ownsPlan ? `<p><button type="button" data-action="round-dates">Set round dates</button></p>` : ""
  if (r.by === "none") return empty(esc(NO_ROUNDS)) + setDates
  const how = r.by === "names"
    ? `A run whose name starts with its round, such as "Round 2:" or "UAT round 2", is in that round.${r.datesAside ? " The round dates the plan's owner recorded are set aside, since run names give the rounds." : ""}`
    : `A run is in the round whose days hold its earliest result, by the round dates the plan's owner recorded as whole days in ${r.timeZone ?? ""}.`
  const intro = `<p class="po-intro">${esc(`Each round's dates, runs and cases run, passed, failed and blocked. ${how} A case counts by the worst of its points' latest passed, failed or blocked result in the round.`)}</p>`
  const rows = r.rows.map(row =>
    `<tr><th scope="row" class="po-nowrap">Round ${row.round}${row.round === r.current ? ' <span class="po-muted">current</span>' : ""}</th>` +
    `<td class="po-nowrap">${row.first ? esc(roundDays(row, d)) : '<span class="po-muted">No result</span>'}</td>` +
    [row.runs, row.cases, row.passed, row.failed, row.blocked].map(numCell).join("") + "</tr>")
  const its = (n: number, one: string, many: string) => (n === 1 ? one : many)
  const notes = [
    r.outside ? `${plural(r.outside, "run")} ${its(r.outside, "falls", "fall")} in no round, since ${r.by === "names" ? `${its(r.outside, "its name carries", "their names carry")} no round` : `${its(r.outside, "its earliest result falls", "their earliest results fall")} outside every round's dates`}.` : "",
    r.rollUps ? `${plural(r.rollUps, "run")} ${its(r.rollUps, "records", "record")} again what other runs recorded, such as a roll-up for a sign-off, so ${its(r.rollUps, "it counts", "they count")} in no round.` : "",
    r.neverRun ? `${plural(r.neverRun, "case")} ${its(r.neverRun, "has", "have")} no passed, failed or blocked result in any round.` : "",
  ].filter(Boolean)
  const notesHtml = notes.length ? `<p class="po-intro">${esc(notes.join(" "))}</p>` : ""
  return intro + table(heads("Round", "Dates") + NUM_HEADS("Runs", "Cases run", "Passed", "Failed", "Blocked"), rows) + notesHtml + setDates + roundCasesHtml(d)
}

// Each case's last outcome in each round with a result and its movement into the current round, the
// cases that need attention first, the first hundred until the viewer asks for every case.
function roundCasesHtml(d: Draw): string {
  const r = d.o.rounds
  if (r.current === null || !r.cases.length) return ""
  const numbers = r.rows.filter(row => row.cases > 0).map(row => row.round)
  const all = d.v.roundsAll || r.cases.length <= ROUNDS_SHOWN
  const shown = all ? r.cases : r.cases.slice(0, ROUNDS_SHOWN)
  const cell = (outcome: RoundOutcome | undefined) => `<td>${outcome ? outcomeTag(outcome) : '<span class="po-muted">Not run</span>'}</td>`
  const rows = shown.map(c =>
    `<tr><th scope="row">${link(d.url(c.caseId), c.title)} <span class="po-id">${c.caseId}</span></th>` +
    `${numbers.map(n => cell(c.outcomes.get(n))).join("")}<td class="po-nowrap">${MOVEMENT_WORDS[c.movement]}</td></tr>`)
  const more = all ? ""
    : `<p class="po-more">The first ${ROUNDS_SHOWN} of ${r.cases.length} cases are shown. <button type="button" class="po-linkish" data-action="rounds-all">Show every case</button></p>`
  return `<h3>Each case by round</h3><p class="po-intro">Each case's last outcome in each round, and how it moved into round ${r.current}, the current round, ` +
    `from the latest earlier round it ran in. The cases that need attention come first.</p>` +
    table(heads("Case", ...numbers.map(n => `Round ${n}`), "Movement"), rows) + more
}

// What an empty retest queue shows: why it stays empty when the page knows, or that no case waits.
const noRetest = (o: Overview) => (o.retestProblem ? `<p class="po-notes">${esc(o.retestProblem)}</p>` : empty("No case waits for a retest."))

function retestBody(d: Draw): string {
  const { o } = d
  const whose = o.settings.readyForRetest.trim()
    ? `whose Bug is ${esc(o.settings.readyForRetest)}, ready for a retest`
    : "whose Bug is in the state the exit criteria name for a retest"
  const set = d.v.retestDefault
  const when = set ? timeWords(set.at, d.locale, d.v.timeZone) : ""
  const byDefault = set ? ` The plan has no exit criteria of its own, so the state is the project's retest default, set by ${esc(set.by || "someone")}${when ? ` on ${esc(when)}` : ""}.` : ""
  const intro = `<p class="po-intro">Failed or blocked cases ${whose}. A Bug a test found is retested only on the configurations where it was found.${byDefault}</p>`
  if (!o.retest.length) return intro + noRetest(o)
  const rows = o.retest.map(r =>
    `<tr><td>${link(d.url(r.caseId), r.title)}</td><td>${configuration(r.configuration)}</td><td>${outcomeTag(r.outcome, r.outcomeName)}</td>` +
    `<td>${r.bugs.map(b => `${link(d.url(b.id), b.title)} <span class="po-id">${b.id}</span>`).join("<br>")}</td><td>${who(r.owner)}</td></tr>`)
  return intro + table(heads("Case", "Configuration", "Outcome", "Bug", "Tester"), rows)
}

function blockedBody(d: Draw): string {
  const { o } = d
  if (!o.blocked.length) return empty("No case is blocked.")
  const rows = o.blocked.map(r =>
    `<tr><td>${link(d.url(r.caseId), r.title)}</td><td>${configuration(r.configuration)}</td>` +
    `<td>${r.waitsOn.map(w => `<div>${waitsWords(w, d)}</div>`).join("")}</td>` +
    `<td>${r.waitsOn.map(w => `<div>${who(w.owner)}</div>`).join("")}</td></tr>`)
  return `<p class="po-intro">Each blocked point and what it waits on: the Bugs its latest result links, or else the first sentence of that result's comment.</p>` +
    table(heads("Case", "Configuration", "Waits on", "Owner"), rows)
}

// The work items linked to the plan, of any type, with how many of each type.
function linkedBody(d: Draw): string {
  const tasks = d.o.facts.tasks
  if (!tasks.length) return empty("No work item is linked to the test plan.")
  const types = new Map<string, number>()
  for (const t of tasks) types.set(t.type, (types.get(t.type) ?? 0) + 1)
  const intro = `<p class="po-intro">${plural(tasks.length, "work item")} ${tasks.length === 1 ? "is" : "are"} linked to the test plan: ${[...types].map(([type, n]) => `${esc(type)} ${n}`).join(", ")}.</p>`
  const rows = tasks.map(t =>
    `<tr><td>${link(d.url(t.id), t.title)} <span class="po-id">${t.id}</span></td><td>${esc(t.type)}</td><td>${esc(t.state)}</td>` +
    `<td>${t.assignedTo ? esc(t.assignedTo.name) : `<span class="po-muted">No one</span>`}</td></tr>`)
  return intro + table(heads("Work item", "Type", "State", "Assigned to"), rows)
}

// The rows of a table of Since yesterday the page shows, and a line that says how many it leaves out.
function sinceRows<T>(d: Draw, rows: readonly T[], which: "latest" | "first"): { shown: readonly T[]; more: string } {
  if (d.v.sinceAll || rows.length <= SINCE_SHOWN) return { shown: rows, more: "" }
  return {
    shown: rows.slice(0, SINCE_SHOWN),
    more: `<p class="po-more">The ${which} ${SINCE_SHOWN} of ${rows.length} are shown. <button type="button" class="po-linkish" data-action="since-all">Show every change</button></p>`,
  }
}

function sinceBody(d: Draw): string {
  const { o, v, locale } = d
  const recorded = o.runsSince === 0 ? "No result was recorded." : o.runsSince === 1 ? "1 result was recorded." : `${o.runsSince} results were recorded.`
  const repeated = o.rolledUpSince === 0 ? ""
    : o.rolledUpSince === 1 ? " 1 more is in a run that records again what other runs recorded, such as a roll-up for a sign-off, so it is left out."
      : ` ${o.rolledUpSince} more are in a run that records again what other runs recorded, such as a roll-up for a sign-off, so they are left out.`
  const intro = `<p class="po-intro">The 24 hours since ${esc(timeWords(o.since, locale, v.timeZone))}. ${recorded}${repeated}</p>`
  const changed = sinceRows(d, o.outcomeChanges, "latest")
  const outcomes = o.outcomeChanges.length
    ? changed.more + table(heads("Case", "Configuration", "Was", "Now", "When"), changed.shown.map(c =>
      `<tr><td>${link(d.url(c.caseId), c.title)}</td><td>${configuration(c.configuration)}</td><td>${outcomeTag(c.from, c.fromName)}</td><td>${outcomeTag(c.to, c.toName)}</td>` +
      `<td>${projectLink(v.projectUrl, PATHS.result(c.runId, c.resultId), timeWords(c.at, locale, v.timeZone))}</td></tr>`))
    : empty("No point's outcome changed.")
  const moved = sinceRows(d, o.bugChanges ?? [], "first")
  const bugs = o.bugChanges === null
    ? empty("Azure DevOps could not say what state each Bug was in yesterday, so Bug changes are not shown.")
    : o.bugChanges.length
      ? moved.more + table(heads("Bug", "Was", "Now"), moved.shown.map(c =>
        `<tr><td>${link(d.url(c.bug.id), c.bug.title)} <span class="po-id">${c.bug.id}</span></td>` +
        `<td>${c.from === null ? `<span class="po-muted">Not filed yet</span>` : esc(c.from)}</td><td>${esc(c.to)}</td></tr>`))
      : empty("No Bug changed state.")
  return `${intro}<h3>Outcomes that changed</h3>${outcomes}<h3>Bugs that changed state</h3>${bugs}`
}

function buildsBody(d: Draw): string {
  const { o, v, locale } = d
  const earlier = o.builds.reduce((n, b) => n + b.earlier, 0)
  const builds = o.builds.length
    ? `<p class="po-intro">The latest result of each point in each build, the build with the latest result first. A run that records again what other runs recorded, such as a roll-up for a sign-off, is left out. A run whose name starts with Roll-up counts as one when other runs have each of its points.</p>` +
      table(`<th scope="col">Build</th>${COUNT_HEADS}<th scope="col">Latest result</th>`, o.builds.map(b =>
        `<tr><td>${b.build ? projectLink(v.projectUrl, PATHS.build(b.build.id), b.build.number) : `<span class="po-muted">No build</span>`}</td>${countCells(b.counts)}<td>${esc(timeWords(b.last, locale, v.timeZone))}</td></tr>`)) +
      (earlier === 0 ? ""
        : earlier === 1 ? `<p class="po-muted">The counts leave out 1 earlier result, replaced by a later result of the same point in the same row.</p>`
          : `<p class="po-muted">The counts leave out ${earlier} earlier results, each replaced by a later result of the same point in the same row.</p>`)
    : empty("No result is recorded yet.")
  const configs = o.configurations
  const configurations = configs.length === 0
    ? empty("The plan has no test points yet.")
    : configs.length === 1
      ? empty(`Every point runs on ${configuration(configs[0].configuration)}.`)
      : table(`<th scope="col">Configuration</th>${COUNT_HEADS}<th scope="col"><span class="po-hidden">Outcomes as a bar</span></th>`, configs.map(c =>
        `<tr><td>${configuration(c.configuration)}</td>${countCells(c.counts)}<td class="po-barcell">${miniBar(c.counts)}</td></tr>`))
  return `<h3>Builds</h3>${builds}<h3>Configurations</h3>${configurations}`
}

// Whether any sign-off recorded an outcome waiting for review, so the table says how many for each.
const anyReview = (signoffs: readonly Signoff[]) => signoffs.some(s => (s.review?.waiting ?? 0) > 0)

type ShownSignoff = Signoff & Standing

// Text a person typed, safe in HTML, with each line break kept.
const typedHtml = (text: string) => esc(text).replace(/\r?\n/g, "<br>")

const problemsHtml = (problems: readonly string[]) =>
  problems.length ? `<ul class="po-errors" role="alert">${problems.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""

// The viewer's latest sign-off that stands, or undefined.
const ownStanding = (d: Draw): ShownSignoff | undefined =>
  d.o.facts.signoffs.filter(s => stands(s) && s.id !== undefined && madeBy(s, d.v.viewerId, d.v.viewerLogin)).pop()

// The name of who made a sign-off, with the sign-in name of their account when someone else who signed
// off has the same name, so the two can be told apart.
function signerHtml(s: ShownSignoff, all: readonly ShownSignoff[]): string {
  const twin = all.some(t => t !== s && t.name.trim() === s.name.trim() && t.byId !== s.byId)
  return esc(s.name) + (twin && s.byLogin ? `<br><span class="po-muted">${esc(s.byLogin)}</span>` : "")
}

// Whether a sign-off stands, or when it was replaced or withdrawn and why, with a button to withdraw the
// viewer's own.
function statusHtml(s: ShownSignoff, d: Draw): string {
  const when = (at: string) => { const words = timeWords(at, d.locale, d.v.timeZone); return words ? ` ${esc(words)}` : "" }
  if (s.withdrawn) return `Withdrawn${when(s.withdrawn.at)}<br>Reason: ${typedHtml(s.withdrawn.reason)}`
  if (s.replaced) return `Replaced${when(s.replaced.at)}`
  const own = s.id !== undefined && madeBy(s, d.v.viewerId, d.v.viewerLogin)
  return "Stands" + (own ? ` <button type="button" class="po-linkish" data-action="withdraw" data-entry="${s.id}">Withdraw</button>` : "")
}

// When a sign-off was made, and who edited or deleted its comment later and when, if anyone did. The
// page reads it as first written either way.
function madeWhenHtml(s: ShownSignoff, d: Draw): string {
  const made = esc(timeWords(s.at, d.locale, d.v.timeZone))
  if (!s.changed) return made
  const when = timeWords(s.changed.at, d.locale, d.v.timeZone)
  const what = s.changed.deleted ? "Deleted from the Discussion" : "Edited"
  return `${made}<br><span class="po-muted">${what} later by ${esc(s.changed.by || "someone")}${when ? ` ${esc(when)}` : ""}</span>`
}

// What a sign-off decided, and the exit criteria not met when it was made. One made before the page
// asked for a decision recorded only whether the plan met them.
export const decidedWords = (s: Signoff) => (s.decision ? DECISION_WORDS[s.decision] : "Not recorded")
export const criteriaThen = (s: Signoff) =>
  s.criteria ? (s.criteria.unmet ? `${s.criteria.unmet} of ${s.criteria.of} not met` : `All ${s.criteria.of} met`) : s.verdict === "go" ? "Met" : "Not met"

function signoffRows(signoffs: readonly ShownSignoff[], d: Draw, status: boolean): string[] {
  const review = anyReview(signoffs)
  const all = d.o.facts.signoffs
  return signoffs.map(s =>
    `<tr><td>${signerHtml(s, all)}</td><td>${esc(s.role)}</td><td>${madeWhenHtml(s, d)}</td><td>${decidedWords(s)}</td><td>${criteriaThen(s)}</td>` +
    `<td class="po-num">${esc(percentWords(s.passPercent, s.counts.passed))}</td>` +
    (review ? `<td class="po-num">${s.review ? s.review.waiting : "Not recorded"}</td>` : "") +
    `<td>${esc(s.note)}</td>` + (status ? `<td>${statusHtml(s, d)}</td>` : "") + "</tr>")
}

const signoffHeads = (signoffs: readonly Signoff[], status: boolean) =>
  heads("Name", "Role", "When", "Decision", "Exit criteria") + `<th scope="col" class="po-num">Passing</th>` +
  (anyReview(signoffs) ? `<th scope="col" class="po-num">Waiting for review</th>` : "") + heads("Note") + (status ? heads("Status") : "")

// What the viewer is about to record, to check before the page records it.
function confirmHtml(d: Draw, draft: { decision: Decision; role: string; note: string; problems: string[] }, viewer: string): string {
  const { o } = d
  const replaces = ownStanding(d)
  const replacedWhen = replaces ? timeWords(replaces.at, d.locale, d.v.timeZone) : ""
  const unread = unreadWords(o.facts.unread, String)
  const linked = linkedWords(o.linkedToFailing, String)
  // Anyone else's No go that stands keeps the page at No go, so a viewer who decides Go hears it first.
  const against = draft.decision === "go" ? o.decision.noGo.filter(s => !madeBy(s, d.v.viewerId, d.v.viewerLogin)).map(s => esc(s.name)) : []
  return `<form class="po-form" data-form="signoff-confirm" novalidate><h3>Check the sign-off before it is recorded</h3>${problemsHtml(draft.problems)}` +
    `<p>Decision: ${DECISION_WORDS[draft.decision]}, with ${criteriaWords(o.criteria)}.</p>` +
    (against.length ? `<p>${listWords(against)} decided No go, so the page stays at No go until ${against.length === 1 ? "that sign-off is" : "those sign-offs are"} changed or withdrawn.</p>` : "") + (unread ? `<p>${unread}</p>` : "") + (linked ? `<p>${linked}</p>` : "") +
    `<p>${esc(viewer)} signs off as ${esc(draft.role)}.</p>` +
    `<p>${passWords(o.counts, o.passPercent)} Points: ${countsWords(o.counts)}.</p>` +
    (o.review.waiting ? `<p>${reviewWords(o.review)}</p>` : "") +
    (draft.note ? `<p>Note: ${typedHtml(draft.note)}</p>` : "") +
    (replaces ? `<p>It replaces your sign-off${replacedWhen ? ` of ${esc(replacedWhen)}` : ""}.</p>` : "") +
    `<p class="po-muted">The Discussion of the plan's work item keeps it, and you can withdraw it later.</p>` +
    `<div class="po-actions"><button type="submit" class="po-primary">Record the sign-off</button>` +
    `<button type="button" data-action="signoff-back">Change it</button></div></form>`
}

// The form that withdraws the viewer's sign-off, with the reason it asks for.
function withdrawHtml(d: Draw, s: ShownSignoff, w: { reason: string; problems: string[] }): string {
  const when = timeWords(s.at, d.locale, d.v.timeZone)
  return `<form class="po-form" data-form="withdraw" novalidate><h3>Withdraw your sign-off${when ? ` of ${esc(when)}` : ""}</h3>${problemsHtml(w.problems)}` +
    `<p class="po-muted">The Discussion of the plan's work item keeps the sign-off and records that you withdrew it, and why.</p>` +
    `<label class="po-field"><span>Reason</span><textarea name="reason" maxlength="1000" rows="3">${esc(w.reason)}</textarea></label>` +
    `<div class="po-actions"><button type="submit" class="po-primary">Withdraw the sign-off</button>` +
    `<button type="button" data-action="withdraw-cancel">Keep it</button></div></form>`
}

const DECISION_MEANS = { go: "Go, the release goes ahead", noGo: "No go, the release does not go ahead" } as const

// One of the two decisions to choose from. Neither is chosen until the viewer chooses, so no one
// decides by leaving the form as it was.
const decisionChoice = (decision: Decision, chosen: Decision | undefined) =>
  `<label><input type="radio" name="decision" value="${decision}"${chosen === decision ? " checked" : ""}><span>${DECISION_MEANS[decision]}</span></label>`

function signoffBody(d: Draw): string {
  const { o, v } = d
  const signoffs = o.facts.signoffs
  const list = signoffs.length ? table(signoffHeads(signoffs, true), signoffRows(signoffs, d, true), "po-signoffs-table") : empty("No one has signed off on this plan yet.")
  const draft = v.signoff ?? { role: "", note: "", problems: [] }
  const viewer = v.viewer.trim()
  const own = ownStanding(d)
  const form = !viewer
    ? empty("The page could not tell who you are, so it cannot record a sign-off.")
    : v.withdraw && own && own.id === v.withdraw.id
      ? withdrawHtml(d, own, v.withdraw)
      : o.gonogo.withheld
        ? empty("No sign-off can be recorded while the page shows no verdict.")
        : draft.confirm && draft.decision
          ? confirmHtml(d, { ...draft, decision: draft.decision }, viewer)
          : `<form class="po-form" data-form="signoff" novalidate><h3>Sign off as ${esc(viewer)}</h3>${problemsHtml(draft.problems)}` +
            `<p class="po-muted">The sign-off records your decision with ${criteriaWords(o.criteria)}, ${o.review.waiting ? "the counts and the outcomes waiting for review, as they stand now" : "and the counts as they stand now"}.</p>` +
            reviewHtml(o, "po-review") + uncountedHtml(o, "po-review") +
            `<fieldset class="po-choice"><legend>Your decision</legend>${decisionChoice("go", draft.decision)}${decisionChoice("noGo", draft.decision)}</fieldset>` +
            `<label class="po-field"><span>Role</span><input name="role" type="text" maxlength="100" autocomplete="organization-title" value="${esc(draft.role)}"></label>` +
            `<label class="po-field"><span>Note</span><textarea name="note" maxlength="1000" rows="3">${esc(draft.note)}</textarea></label>` +
            `<div class="po-actions"><button type="submit" class="po-primary">Sign off</button></div></form>`
  return `<p class="po-intro">Who signed off on the plan, what each decided, and the exit criteria and pass rate at the time. While anyone's No go stands, the page shows No go. A later sign-off replaces the same person's earlier one, and each person can withdraw their own. ` +
    `Each sign-off is also recorded in the Discussion of the plan's work item, which keeps who made it and when.</p>` +
    `${list}${form}<div class="po-actions"><button type="button" data-action="print">Print the sign-off sheet</button></div>`
}

// ---- The tab view ----

// A count on a tab, which names what it counts on hover and to a screen reader, or nothing for none.
// A warning sign in a badge that needs attention, so its red is not the only sign. A screen reader
// hears the badge's words instead.
const WARNING = `<svg class="po-badge-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 2L14.5 13.5H1.5z"/><path d="M8 6.5v3M8 11.6v.1"/></svg>`

const badgeHtml = (n: number, words: string, alert = false) =>
  n ? ` <span class="po-badge${alert ? " po-badge-alert" : ""}" title="${words}" aria-hidden="true">${alert ? WARNING : ""}${n}</span><span class="po-hidden">, ${words}</span>` : ""

// The Bugs tab counts the Bugs that hold the go-live when any does, since its warning sign says so,
// and names the open Bugs found beside them.
function holdingBadgeWords(holding: number, open: number): string {
  if (holding < open) return `${holding} of the ${open} open Bugs found by this plan ${holding === 1 ? "does" : "do"} not meet the exit criteria.`
  return holding === 1 ? "The 1 open Bug found by this plan does not meet the exit criteria." : `None of the ${holding} open Bugs found by this plan meets the exit criteria.`
}

function tabsHtml(d: Draw): string {
  const { o, v } = d
  const open = o.bugs.filter(r => !isClosed(r.bug)).length
  const holding = o.holding.length
  const retest = o.retest.length
  const blocked = o.blocked.length
  const badges: Partial<Record<TabId, string>> = {
    bugs: holding ? badgeHtml(holding, holdingBadgeWords(holding, open), true) : badgeHtml(open, `${plural(open, "open Bug")} found by this plan. None fails the exit criteria.`),
    retest: badgeHtml(retest, `${plural(retest, "point")} ${retest === 1 ? "waits" : "wait"} for a retest.`),
    blocked: badgeHtml(blocked, `${blocked === 1 ? "1 point is" : `${blocked} points are`} blocked.`),
  }
  const title = (tab: TabId) => (tab === "summary" ? "Summary" : SECTIONS.find(s => s.id === tab)!.title)
  // A tab the plan does not show opens as Summary.
  const tabs = tabsOf(o)
  const shown = tabs.includes(v.tab) ? v.tab : "summary"
  const buttons = tabs.map(tab => {
    const selected = tab === shown
    return `<button type="button" role="tab" id="po-tab-${tab}" data-tab="${tab}" aria-selected="${selected}" aria-controls="po-panel" tabindex="${selected ? 0 : -1}">${title(tab)}${badges[tab] ?? ""}</button>`
  }).join("")
  // The page draws only the selected tab's panel, and every tab fills that one panel, so each tab
  // controls it and the panel is labelled by the tab that fills it now.
  const panel = shown === "summary" ? summaryHtml(d) : sectionHtml(d, shown)
  return `<div class="po-tabs" role="tablist" aria-label="Sections">${buttons}</div>` +
    `<div class="po-panel" id="po-panel" role="tabpanel" aria-labelledby="po-tab-${shown}" tabindex="0">${panel}</div>`
}

// ---- The sign-off sheet, shown only in print ----

// Which plan a printed sheet signs: its id, and the project and organization it lives in when known.
const whereWords = (id: number, v: PageView) =>
  `Plan ${id}${v.project ? ` in project ${v.project}${v.organization ? ` of organization ${v.organization}` : ""}` : ""}.`

function printHtml(d: Draw): string {
  const { o, v, locale } = d
  const plan = o.facts.plan
  const criteria = o.gonogo.withheld ? `<p>${esc(o.gonogo.withheld)}</p>`
    : `<ul>${o.gonogo.untested ? `<li>Not met. ${UNTESTED_RULE} ${esc(o.gonogo.untested)}</li>` : ""}` +
      `${unmetFirst(o.gonogo.criteria).map(c => `<li>${c.met ? "Met" : "Not met"}. ${esc(c.rule)} ${esc(c.actual)}</li>`).join("")}</ul>`
  const unread = unreadWords(o.facts.unread, String)
  const linked = linkedWords(o.linkedToFailing, String)
  const unlisted = o.holding.length - PRINT_SHOWN
  const holding = o.holding.length
    ? `<ul>${o.holding.slice(0, PRINT_SHOWN).map(r => `<li>${esc(bugName(r.bug))}, ${esc(r.bug.title)}. ${severityWords(r.bug.severity)}, ${priorityWords(r.bug.priority).toLowerCase()}, ${esc(r.bug.state)}.` +
      `${r.bug.under === null ? "" : ` Under ${esc(parentWords(d, r.bug.under))}.`} ${r.bug.assignedTo ? `Assigned to ${esc(r.bug.assignedTo.name)}.` : "Not assigned."}</li>`).join("")}</ul>` +
      (unlisted <= 0 ? ""
        : unlisted === 1 ? "<p>1 more Bug does not meet the exit criteria, and the Bugs section of the page lists it.</p>"
          : `<p>${unlisted} more Bugs do not meet the exit criteria, and the Bugs section of the page lists them.</p>`)
    : "<p>No Bug fails the exit criteria.</p>"
  // The sheet lists the sign-offs that stand and counts the rest, which the page lists.
  const standing = o.facts.signoffs.filter(stands)
  const gone = o.facts.signoffs.length - standing.length
  const signoffs = !o.facts.signoffs.length ? "<p>No one has signed off on this plan yet.</p>"
    : !standing.length ? "<p>No sign-off stands.</p>"
      : `<table class="po-table"><thead><tr>${signoffHeads(standing, false)}</tr></thead><tbody>${signoffRows(standing, d, false).join("")}</tbody></table>` +
        (gone === 0 ? ""
          : gone === 1 ? "<p>1 more was replaced or withdrawn, and the Sign-off section of the page lists it.</p>"
            : `<p>${gone} more were replaced or withdrawn, and the Sign-off section of the page lists them.</p>`)
  const decided = decisionWords(o, iso => timeWords(iso, locale, v.timeZone))
  const lines = Array.from({ length: 3 }, () => "<tr><td></td><td></td><td></td><td></td><td></td></tr>").join("")
  return `<div class="po-print"><h1>Sign-off sheet</h1>` +
    `<p class="po-print-plan">${esc(plan.name)}</p><p>${esc(whereWords(plan.id, v))}</p><p>${esc(metaWords(plan, v.today, locale, v.timeZone))}</p><p>Printed ${zonedDayWords(v.today, locale, v.timeZone)}.${v.readAt ? ` The numbers are as of ${esc(timeWords(v.readAt, locale, v.timeZone))}.` : ""}</p>` +
    `<h2>${verdictLine(o, v)}</h2>${decided ? `<p>${esc(decided)}</p>` : ""}${criteria}${unread ? `<p>${unread}</p>` : ""}${linked ? `<p>${linked}</p>` : ""}` +
    `<h2>Points</h2><p>${countsWords(o.counts)}.</p><p>${passWords(o.counts, o.passPercent)}</p>${reviewHtml(o, "", false)}${uncountedHtml(o)}` +
    `<h2>Bugs that do not meet the exit criteria</h2>${holding}` +
    `<h2>Sign-offs recorded</h2>${signoffs}` +
    `<h2>Signatures</h2><table class="po-table po-sign"><thead><tr>${heads("Name", "Role", "Go or No go", "Signature", "Date")}</tr></thead><tbody>${lines}</tbody></table></div>`
}
