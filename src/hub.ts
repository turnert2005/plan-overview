// Test Plan Overview: a page in the Test Plans group that shows one test plan, whether it can go live and
// what it still needs. It reads the plan live with the viewer's own access and draws it with
// src/render.ts. Each plan's exit criteria and sign-offs are on the record of the plan's work item, as
// comments in its Discussion, which Azure DevOps keeps with the account that made each and when
// (src/record.ts). The page writes nothing to the extension's data storage for a plan, and reads it only
// to name a document that no entry backs. The project's retest default is on the record too, as the
// newest entry that sets it on any plan of the project (src/retestDefault.ts). The URL keeps the plan as
// the query value planId, and each viewer's choice of view is saved for them.

import * as SDK from "azure-devops-extension-sdk"
import {
  CommonServiceIds, getClient, type IExtensionDataManager, type IExtensionDataService, type IHostNavigationService, type ILocationService, type IProjectPageService,
} from "azure-devops-extension-api"
import { TestRestClient, type TestCaseResult, type TestRun } from "azure-devops-extension-api/Test"
import { TestPlanRestClient, type TestPlan } from "azure-devops-extension-api/TestPlan"
import { WorkItemTrackingRestClient, type WorkItem } from "azure-devops-extension-api/WorkItemTracking"

import {
  analyticsBase, bugIdsOf, bugStatesOf, bugsOf, caseLinksOf, childrenOf, chunks, descriptionOf, isDarkBackground, linkedIdsOf, localDay, mapLimit, othersOf, planChoices, planIdOf, planLinkProblemOf,
  notRunReasonsOf, otherProjectTypesOf, planInfoOf, pointsOf, readLayout, readyStateOf, resultsOf, statesBeforeOf, suitesOf, tasksOf, testLinksOf, trendUrl, underTestOf, unreadOf,
  type OtherCategories, type StateCategories,
} from "./adapt"
import { criteriaEntry, historyPatch, retestDefaultEntry, roundDatesEntry, signoffEntry, withdrawalEntry } from "./audit"
import {
  defaultWords, draftAfterDefault, draftOf, editorHtml, FIRST_FIELD, readDefaultDraft, readDraft, readRoundDatesDraft, readyStateFrom, retestDefaultHtml, roundDatesDraftOf,
  roundDatesHtml, roundDatesOf, settingsOf, type CriteriaDraft, type RoundDatesDraft,
} from "./editor"
import { isMissing, messageOf, writeFailureWords } from "./errors"
import { exportFile, type ExportFile, type ExportKind } from "./exportFiles"
import { fitChart } from "./fit"
import { defaultsFor, type PlanSettings } from "./gonogo"
import { pickerPace, planLoads } from "./loading"
import type { PlanChoice, Result } from "./model"
import { overview, type Overview, type PlanFacts } from "./overview"
import { allPages, answered, pacedFetch, planList, READS_AT_ONCE, runProgressWords, runResults, tracked, waitWords, whileAnswering, withLinkedItems } from "./reads"
import {
  ANY_CASE, caseTable, isCaseOutcome, isCaseSort, isTabId, messageHtml, noPlansHtml, pageHtml, planMatchWords, planOptionsHtml, plansMatching, resultKey, tabHash, tabOfHash, TABS, tabsOf, trendFigure, verdictLine, verdictNews,
  type CaseFilter, type Layout, type PageView, type SectionId, type TabId, type VerdictSeen,
} from "./render"
import { entriesOf, needsVersions, readRecord, storedNotices, verdictWithheld, type PlanRecord, type RecordEntry } from "./record"
import { DEFAULT_WORDS, projectDefault, sameLatest, withRetestDefault, type DefaultCandidate, type DefaultRead } from "./retestDefault"
import { madeBy, makeSignoff, makeWithdrawal, type Decision } from "./signoff"
import { readTrend, trendApply, trendStart, type TrendDay } from "./trend"
import { timeWords } from "./words"

// The collections of the extension's data storage where versions before 2.0 kept one document per plan,
// keyed by its id. The page only reads them now.
const SETTINGS = "plan-settings"
const SIGNOFFS = "plan-signoffs"
// The comments of a plan's work item read at a time, and the most the page reads.
const COMMENTS_PAGE = 200
const MOST_COMMENTS = 20_000
// The viewer's own choice of view, saved for them alone.
const VIEW_KEY = "view"

const DAY_MS = 86_400_000
// The viewer's own time zone, as the browser gives it. The page shows every day and time in it.
const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone
const SAVE_TIMEOUT_MS = 15_000
// A read of the files attached to one result gives up after this long, and the result says so.
const FILES_TIMEOUT_MS = 20_000
// A read of the plan stops when Azure DevOps has not answered for this long, however long it has run.
const QUIET_MS = 60_000
// The host hides the page behind its spinner until the page says it has loaded. A plan that reads in
// less time shows at once; a larger one shows its own progress after this long.
const SHOW_PAGE_AFTER_MS = 1_500
const ID_BATCH = 200
// The numbers of the REST clients' enums: ResultDetails.WorkItems, WorkItemExpand.Relations and
// WorkItemErrorPolicy.Omit, which leaves out a work item that cannot be read instead of failing.
const RESULTS_WITH_BUGS = 2
const WITH_RELATIONS = 1
const OMIT_MISSING = 2

interface Loaded {
  project: string
  collectionUrl: string
  plans: PlanChoice[]
  facts: PlanFacts
  settings: PlanSettings
  // The default criteria with the project's own ready-for-retest state, which apply until the record
  // names criteria.
  defaults: PlanSettings
  // The entries on the record of the plan's work item, or null when they could not be read.
  entries: RecordEntry[] | null
  // The comment that holds the latest change to the criteria on the record, so a save over a newer one
  // stops.
  criteriaId: number | null
  // The comment that holds the plan owner's latest round dates on the record, so a save over a newer
  // one stops, and whether the page cannot read it.
  roundDatesId: number | null
  roundDatesUnread: boolean
  // Why the page gives no verdict, when it cannot read the record or its latest change to the criteria.
  withheld: string | null
  // The documents the extension's data storage holds for the plan, which decide nothing.
  stored: { settings: unknown; signoffs: unknown }
  // The project's retest default as the record sets it, which a plan whose record was read and names no
  // criteria works by.
  retestDefault: DefaultRead
  // The Bug states the project knows, offered for the ready-for-retest state when the page could not
  // read every state of its Bug types, which facts.bugStates then leaves out.
  states: string[]
  // What the page could not read or does not trust, by where it came from, one sentence each.
  notes: { reads: string[]; record: string[] }
  since: string
  today: string
  // When the read began, so the page can say how fresh its numbers are.
  readAt: string
}

const root = (): HTMLElement => document.getElementById("root") as HTMLElement
let loaded: Loaded | null = null
let current: Overview | null = null
let chartWatch: ResizeObserver | null = null
// The verdict the page last drew, so a drawing that changes it can say so.
let seen: VerdictSeen | undefined
let layout: Layout = "page"
let tab: TabId = "summary"
let signoffDraft: PageView["signoff"]
// The viewer's sign-off they are withdrawing, with the reason typed so far.
let withdrawDraft: PageView["withdraw"]
// The exit criteria form as the viewer left it to change the project's retest default, kept until they
// return to it.
let criteriaDraft: CriteriaDraft | undefined
// How the viewer finds and sorts the cases, and the parts they opened, kept across drawings.
let cases: CaseFilter = ANY_CASE
// Whether the viewer asked to see every change in Since yesterday, kept until another plan opens.
let sinceAll = false
// Whether the viewer asked to see every case in Rounds.
let roundsAll = false
// What the viewer typed in the box that finds a plan, kept across drawings and plans.
let planFind = ""
const opened = new Set<string>()
// The case rows the viewer opened to list their results, kept until another plan opens.
const casesOpen = new Set<string>()
// The Bugs the viewer opened to show their gap, by id, kept until another plan opens.
const bugsOpen = new Set<number>()
// How many files are attached to each result, by resultKey, or null when they could not be read, and
// the results being read, both kept until the plan is read again.
let files = new Map<string, number | null>()
let filesReading = new Set<string>()
// Why the last read failed while the page kept what it read before, until a read succeeds.
let readProblem: string | undefined
// Why the last export failed, until a read or an export succeeds.
let exportProblem: string | undefined
let saving = false

// Shows one sentence in place of the page, and a way to try again when a read failed.
function showMessage(text: string, alert = false, retry = false): void {
  root().classList.remove("po-busy")
  root().innerHTML = messageHtml(text, alert, retry)
  if (retry) root().querySelector<HTMLElement>('[data-action="retry"]')?.focus()
}

// The first read: what the page is doing, and under it how far the read has come, which no screen
// reader announces at each step.
function showReading(): void {
  root().classList.remove("po-busy")
  root().innerHTML = '<p class="po-status" role="status">Reading the plan.</p><p class="po-status" data-progress></p>'
}

// Keeps the page on screen while it reads the plan again: Refresh shows it is busy, and the line that
// says when the plan was read says what is happening instead.
function showBusy(text: string): void {
  const page = root()
  page.classList.add("po-busy")
  const button = page.querySelector<HTMLButtonElement>('[data-action="refresh"]')
  if (button) {
    button.setAttribute("aria-disabled", "true")
    button.textContent = "Refreshing"
  }
  const at = page.querySelector("#po-read-at")
  if (at) {
    at.textContent = text
    if (!page.querySelector("[data-progress]")) at.insertAdjacentHTML("afterend", '<span class="po-read" data-progress></span>')
  }
}

function showProgress(text: string): void {
  const at = root().querySelector("[data-progress]")
  if (at) at.textContent = text
}

// ---- Azure DevOps services ----

let manager: Promise<IExtensionDataManager> | null = null

// The data manager, made once and kept, so a save does not wait for a new handshake.
function dataManager(): Promise<IExtensionDataManager> {
  manager ??= (async () => {
    const service = await SDK.getService<IExtensionDataService>(CommonServiceIds.ExtensionDataService)
    return service.getExtensionDataManager(SDK.getExtensionContext().id, await SDK.getAccessToken())
  })()
  manager.catch(() => { manager = null })
  return manager
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Azure DevOps did not answer within ${ms / 1000} seconds.`)), ms)
    work.then(v => { clearTimeout(timer); resolve(v) }, e => { clearTimeout(timer); reject(e) })
  })
}

// A saved document, or null when there is none.
async function readDoc(collection: string, id: string): Promise<unknown> {
  try {
    return (await (await dataManager()).getDocument(collection, id, { defaultValue: null })) ?? null
  } catch (error) {
    if (isMissing(error)) return null
    throw error
  }
}

// The comments of a work item as Azure DevOps keeps them, which the SDK's client does not read. Each
// keeps the account that made it and when, and each version of a comment someone edited or deleted.
class DiscussionClient extends WorkItemTrackingRestClient {
  commentsPage(project: string, workItemId: number, continuationToken?: string): Promise<{ comments?: unknown; count?: unknown; continuationToken?: unknown } | null> {
    return this.beginRequest({
      apiVersion: "7.1-preview.4",
      routeTemplate: "{project}/_apis/wit/workItems/{workItemId}/comments/{commentId}",
      routeValues: { project, workItemId },
      queryParams: { includeDeleted: true, $top: COMMENTS_PAGE, ...(continuationToken ? { continuationToken } : {}) },
    })
  }

  versions(project: string, workItemId: number, commentId: number): Promise<unknown> {
    return this.beginRequest({
      apiVersion: "7.1-preview.1",
      routeTemplate: "{project}/_apis/wit/workItems/{workItemId}/comments/{commentId}/versions/{version}",
      routeValues: { project, workItemId, commentId },
    })
  }
}

// The entries on the record of a plan's work item, and the work item's revision when the read began. A
// test plan is a work item with the plan's id. The revision is read first, so a comment added during
// the read changes it, and a save that tests it is refused.
async function readEntries(project: string, planId: number): Promise<{ entries: RecordEntry[]; rev: number }> {
  const client = getClient(DiscussionClient)
  const { rev } = await client.getWorkItem(planId, project, ["System.Id"])
  if (typeof rev !== "number") throw new Error("Azure DevOps gave no revision for the plan's work item.")
  const comments: unknown[] = []
  let token: string | undefined
  for (let read = 0; read < MOST_COMMENTS; read += COMMENTS_PAGE) {
    const page = await client.commentsPage(project, planId, token)
    if (Array.isArray(page?.comments)) comments.push(...page.comments)
    else if (page?.count !== 0) throw new Error("Azure DevOps gave the comments of the plan's work item in a form the page cannot read.")
    token = typeof page?.continuationToken === "string" && page.continuationToken ? page.continuationToken : undefined
    if (token) continue
    const changed = comments.filter(needsVersions) as { id: number }[]
    const lists = await mapLimit(changed, READS_AT_ONCE, c => client.versions(project, planId, c.id))
    return { entries: entriesOf(comments, new Map(changed.map((c, i) => [c.id, lists[i]]))), rev }
  }
  throw new Error(`the plan's work item has more than ${MOST_COMMENTS} comments.`)
}

// The record of the plan the page shows, read again from its work item.
const readRecordOf = (data: Loaded) => readEntries(data.project, data.facts.plan.id)

const readRecordNow = (data: Loaded) => withTimeout(readRecordOf(data), SAVE_TIMEOUT_MS)

// Adds an entry to the Discussion of the plan's work item, whose comment keeps the account that made it
// and when, and gives the entries the record now holds. Given the record the page read, Azure DevOps
// refuses the entry when the work item has changed since.
async function recordOnPlan(data: Loaded, entry: string, read?: { entries: RecordEntry[]; rev: number }): Promise<RecordEntry[] | null> {
  await withTimeout(getClient(WorkItemTrackingRestClient).updateWorkItem(historyPatch(entry, read?.rev), data.facts.plan.id, data.project), SAVE_TIMEOUT_MS)
  // The record is read again, so an entry someone else made meanwhile shows too. When that read fails,
  // the page shows the record as one it could not read, since only the comments say who made an entry.
  return readRecordNow(data).then(r => r.entries, () => null)
}

// The plans of the project whose Discussion mentions its retest default, as its search finds them, and
// when each work item last changed. The search finds only the work items the viewer may read.
async function defaultCandidates(project: string): Promise<DefaultCandidate[]> {
  const wit = tracked(getClient(WorkItemTrackingRestClient))
  const query = `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = '${project.replace(/'/g, "''")}'` +
    ` AND [System.WorkItemType] IN GROUP 'Microsoft.TestPlanCategory' AND [System.History] CONTAINS WORDS '${DEFAULT_WORDS}'` +
    " ORDER BY [System.ChangedDate] DESC"
  const ids = ((await wit.queryByWiql({ query }, project, undefined, undefined, ID_BATCH)).workItems ?? []).map(w => w.id).filter(id => Number.isInteger(id))
  if (!ids.length) return []
  const items = await wit.getWorkItems(ids, undefined, ["System.ChangedDate"], undefined, undefined, OMIT_MISSING)
  return items.filter((w): w is WorkItem => !!w).map(w => ({ item: w.id, changedAt: String(w.fields?.["System.ChangedDate"] ?? "") }))
}

const DEFAULT_PLAN_UNREAD = "The record of the plan's work item could not be read, so the project's retest default is not known."
const DEFAULT_UNSEARCHED = "The plans of the project could not be searched for its retest default, so no default applies."

// The project's retest default as the record sets it, from the entries of the plan's own work item, read
// already, and of the plans the search finds, or what the page says when it cannot tell.
async function readRetestDefault(project: string, planId: number, planEntries: RecordEntry[] | null, found?: Promise<DefaultCandidate[]>): Promise<DefaultRead> {
  if (!planEntries) return { standing: null, known: false, latest: null, problems: [DEFAULT_PLAN_UNREAD] }
  let candidates: DefaultCandidate[]
  try {
    candidates = await (found ?? defaultCandidates(project))
  } catch (error) {
    console.warn("Test Plan Overview could not search the project for its retest default.", error)
    return { standing: null, known: false, latest: null, problems: [DEFAULT_UNSEARCHED] }
  }
  return projectDefault({ item: planId, entries: planEntries }, candidates, async item => (await readEntries(project, item)).entries)
}

// Whether the plan works by its record's criteria or, naming none, by the defaults and the project's
// retest default. A record that could not be read is neither.
const hasNoCriteria = (data: Loaded) => data.entries !== null && data.criteriaId === null

// The record as the page shows it: the criteria, the sign-offs and what the page says of each, with the
// documents storage holds named when no entry backs them. A plan whose record names no criteria takes
// the project's retest default, and what the page says of that default.
function applyRecord(data: Loaded, entries: RecordEntry[] | null): void {
  const record: PlanRecord = readRecord(entries ?? [], data.defaults, data.facts.plan.ownerId)
  const stored = entries ? storedNotices(record, data.stored.settings, data.stored.signoffs) : { settings: [], signoffs: [] }
  const noCriteria = entries !== null && record.criteriaId === null
  data.entries = entries
  data.settings = withRetestDefault(record.settings, noCriteria, data.retestDefault.standing)
  data.criteriaId = record.criteriaId
  data.roundDatesId = record.roundDatesId
  data.roundDatesUnread = record.roundDatesUnread
  data.facts.roundDates = record.roundDates
  data.withheld = verdictWithheld(entries, record)
  data.facts.signoffs = record.signoffs
  data.notes.record = [...record.problems, ...(noCriteria ? data.retestDefault.problems : []), ...stored.settings, ...stored.signoffs]
}

async function navigation(): Promise<IHostNavigationService> {
  return SDK.getService<IHostNavigationService>(CommonServiceIds.HostNavigationService)
}

async function queryValues(): Promise<Record<string, string>> {
  try {
    return (await (await navigation()).getQueryParams()) ?? {}
  } catch {
    return {}
  }
}

// The tab the host's URL holds. Each tab the viewer picks goes in as a new history entry, so back
// and forward step through the tabs, while a move with the arrow keys only replaces the entry.
let tabInUrl: TabId = "summary"

async function hashValue(): Promise<string> {
  try {
    return (await (await navigation()).getHash()) ?? ""
  } catch {
    return ""
  }
}

function keepTabInUrl(replace: boolean): void {
  if (layout !== "tabs" || tab === tabInUrl) return
  tabInUrl = tab
  const hash = tabHash(tab)
  void navigation()
    .then(nav => (replace ? nav.replaceHash(hash) : nav.setHash(hash)))
    .catch((error: unknown) => console.warn("Test Plan Overview could not put the tab in the URL.", error))
}

// Opens the tab the URL holds after back or forward. It asks the host for the hash as it is now, so
// the echo of a tab picked a moment ago cannot open that tab again over a newer one.
async function followTabInUrl(): Promise<void> {
  const next = tabOfHash(await hashValue()) ?? "summary"
  tabInUrl = next
  if (next === tab) return
  tab = next
  if (layout === "tabs") draw()
}

async function keepPlanInUrl(planId: number): Promise<void> {
  try {
    ;(await navigation()).setQueryParams({ planId: String(planId) })
  } catch (error) {
    console.warn("Test Plan Overview could not put the plan in the URL.", error)
  }
}

async function projectName(): Promise<string> {
  const project = SDK.getWebContext().project ?? (await (await SDK.getService<IProjectPageService>(CommonServiceIds.ProjectPageService)).getProject())
  if (!project?.name) throw new Error("This page has no project, so it cannot find a test plan.")
  return project.name
}

async function collectionUrl(): Promise<string> {
  try {
    const url = await (await SDK.getService<ILocationService>(CommonServiceIds.LocationService)).getServiceLocation()
    if (url) return url.endsWith("/") ? url : `${url}/`
  } catch (error) {
    console.warn("Test Plan Overview could not read the collection's address.", error)
  }
  return `https://dev.azure.com/${encodeURIComponent(SDK.getHost().name)}/`
}

// ---- Reading a plan ----

// What the page says when a list has more pages than it reads.
const CUT_WORDS = {
  plans: "The project has more test plans than the page can list, so the list of plans leaves some out.",
  suites: "The plan has more suites than the page can read, so some suites are left out.",
  points: "The plan has more test points than the page can read, so the counts leave some points out.",
  runs: "The plan has more test runs than the page can read, so some runs are left out.",
  results: "A test run has more results than the page can read, so some of its results are left out.",
}

// A read the page can do without: its answer, or the fallback with a note of what is missing.
async function optional<T>(read: () => Promise<T>, fallback: T, note: string, notes: string[]): Promise<T> {
  try {
    return await read()
  } catch (error) {
    console.warn(`Test Plan Overview: ${note}`, error)
    notes.push(note)
    return fallback
  }
}

async function workItems(ids: number[], read: (batch: number[]) => Promise<WorkItem[]>): Promise<(WorkItem | null)[]> {
  return (await mapLimit(chunks(ids, ID_BATCH), READS_AT_ONCE, read)).flat()
}

async function readResults(project: string, planId: number, onRun: (done: number, total: number) => void, notes: string[]): Promise<Result[]> {
  const tests = tracked(getClient(TestRestClient))
  const read = await runResults<TestRun, TestCaseResult>({
    runs: (skip, top) => tests.getTestRuns(project, undefined, undefined, undefined, planId, false, undefined, skip, top),
    results: (run, skip, top) => tests.getTestResults(project, run.id, RESULTS_WITH_BUGS, skip, top),
  }, onRun, what => notes.push(CUT_WORDS[what]))
  return read.flatMap(r => resultsOf(r.results, r.run.id, r.run.name ?? ""))
}

// The project's Bug types, its default Bug type first, and the category of each of their states.
async function readBugTypes(project: string): Promise<{ types: Set<string>; categories: StateCategories; states: string[] }> {
  const wit = tracked(getClient(WorkItemTrackingRestClient))
  const category = await wit.getWorkItemTypeCategory(project, "Microsoft.BugCategory")
  const types = [...new Set([category?.defaultWorkItemType?.name, ...(category?.workItemTypes ?? []).map(t => t.name)].filter((t): t is string => !!t))]
  if (!types.length) throw new Error("The project names no Bug type.")
  const categories = new Map<string, Map<string, string>>()
  const states: string[] = []
  await Promise.all(types.map(async type => {
    try {
      const list = await wit.getWorkItemTypeStates(project, type)
      categories.set(type, new Map(list.map(s => [s.name, s.category])))
      for (const s of list) if (!states.includes(s.name)) states.push(s.name)
    } catch (error) {
      console.warn(`Test Plan Overview could not read the states of ${type}.`, error)
    }
  }))
  return { types: new Set(types), categories, states }
}

// The category of each state of the Bug types in each other project a Bug comes from. A type whose
// states could not be read is left out, so its states are guessed from their names.
async function readOtherCategories(wanted: ReadonlyMap<string, ReadonlySet<string>>): Promise<OtherCategories> {
  const wit = tracked(getClient(WorkItemTrackingRestClient))
  const read = new Map<string, StateCategories>()
  await Promise.all([...wanted].map(async ([project, types]) => {
    const categories = new Map<string, Map<string, string>>()
    read.set(project, categories)
    await Promise.all([...types].map(async type => {
      try {
        const list = await wit.getWorkItemTypeStates(project, type)
        categories.set(type, new Map(list.map(s => [s.name, s.category])))
      } catch (error) {
        console.warn(`Test Plan Overview could not read the states of ${type} in another project.`, error)
      }
    }))
  }))
  return read
}

async function readAnalytics(base: string, project: string, plan: { id: number; startDate: string | null }, today: string): Promise<TrendDay[]> {
  const token = await SDK.getAccessToken()
  const apply = trendApply(plan.id, trendStart(plan.startDate, today), today)
  let status = 0
  for (const version of ["v4.0-preview", "v3.0-preview"]) {
    const response = await fetch(trendUrl(base, project, version, apply), { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } })
    answered()
    if (response.ok) return readTrend(await response.json())
    status = response.status
    if (status === 401 || status === 403) break
  }
  throw new Error(`Analytics answered ${status}.`)
}

// What the first read says about a link whose planId names no plan. It is dropped once a read
// succeeds, since later reads have no link to speak of.
let linkProblem = ""

async function readPlan(requested: number | null, onRun: (done: number, total: number) => void): Promise<Loaded | null> {
  // One time for the read, so the "As of" line, today and the start of Since yesterday agree.
  const now = new Date()
  const readAt = now.toISOString()
  const [project, collection] = await Promise.all([projectName(), collectionUrl()])
  const testPlans = tracked(getClient(TestPlanRestClient))
  const wit = tracked(getClient(WorkItemTrackingRestClient))
  const notes: Loaded["notes"] = { reads: [], record: [] }
  const cut = (what: keyof typeof CUT_WORDS) => () => notes.reads.push(CUT_WORDS[what])
  if (linkProblem) notes.reads.push(linkProblem)

  const { plans, defaultId } = planChoices(await planList(testPlans, project, cut("plans")))
  let plan: TestPlan | null = null
  if (requested !== null) {
    try {
      plan = await testPlans.getTestPlanById(project, requested)
    } catch (error) {
      console.warn("Test Plan Overview could not open the plan in the link.", error)
    }
    if (!plan?.id) {
      notes.reads.push(`Plan ${requested} from the link could not be opened in this project, so the plan changed last opens instead. It may have been deleted, or your account may not have permission to read it.`)
    }
  }
  if (!plan?.id) {
    if (defaultId === null) {
      root().classList.remove("po-busy")
      root().innerHTML = noPlansHtml(`${collection}${encodeURIComponent(project)}/`)
      return null
    }
    plan = await testPlans.getTestPlanById(project, defaultId)
  }
  const planId = plan.id
  if (planId !== requested) void keepPlanInUrl(planId)

  const info = planInfoOf(plan, TIME_ZONE)
  const today = localDay(now, TIME_ZONE)
  const since = new Date(now.getTime() - DAY_MS)
  const rootSuiteId = plan.rootSuite?.id

  // A record that cannot be read gets its own note when the page applies it. Storage decides nothing,
  // so a document it cannot give is not worth one.
  const unsaid: string[] = []
  const recordRead = optional(() => readEntries(project, planId), null, "The record of the plan's work item could not be read.", unsaid)
  // The project's retest default is found beside the other reads: its search starts at once, and the
  // plans it finds are read once the plan's own record is. Its own note says when it could not be found.
  const found = defaultCandidates(project)
  found.catch(() => undefined)
  const defaultRead = recordRead.then(r => readRetestDefault(project, planId, r?.entries ?? null, found))
  defaultRead.catch(() => undefined)
  const [suites, points, results, bugTypes, planItem, trend, onRecord, storedSettings, storedSignoffs] = await Promise.all([
    allPages(token => testPlans.getTestSuitesForPlan(project, planId, 0, token, false), cut("suites")).then(suitesOf),
    rootSuiteId
      ? allPages(token => testPlans.getPointsList(project, planId, rootSuiteId, undefined, undefined, token, true, true, true), cut("points")).then(p => pointsOf(p, rootSuiteId))
      : Promise.resolve([]),
    readResults(project, planId, onRun, notes.reads).then(read => optional(() => withLinkedItems(read, links => wit.queryWorkItemsForArtifactUris({ artifactUris: links }, project)), read,
      "The work items linked to the test results could not be read, so a work item outside the Bug category that a result names may be left out.", notes.reads)),
    optional(() => readBugTypes(project), { types: new Set(["Bug"]), categories: new Map(), states: [] },
      "The project's Bug types could not be read, so only work items of type Bug count as Bugs.", notes.reads),
    optional(() => wit.getWorkItem(planId, undefined, undefined, undefined, WITH_RELATIONS), null, "The work items linked to the plan could not be read.", notes.reads),
    optional(() => readAnalytics(analyticsBase(collection), project, info, today), null, "The trend could not be read from Analytics, so it is left out.", notes.reads),
    recordRead,
    optional(() => readDoc(SETTINGS, String(planId)), null, "The stored exit criteria could not be read.", unsaid),
    optional(() => readDoc(SIGNOFFS, String(planId)), null, "The stored sign-offs could not be read.", unsaid),
  ])

  // The work items linked to the plan are read with their links, since a Bug that is a child of one
  // counts as found by the plan.
  const caseIds = [...new Set(points.map(p => p.caseId))]
  const linkedIds = linkedIdsOf(planItem)
  const [cases, linked] = await Promise.all([
    workItems(caseIds, ids => wit.getWorkItems(ids, undefined, undefined, undefined, WITH_RELATIONS, OMIT_MISSING)),
    optional(() => workItems(linkedIds, ids => wit.getWorkItems(ids, undefined, undefined, undefined, WITH_RELATIONS, OMIT_MISSING)),
      null, "The work items linked to the plan could not be read.", notes.reads),
  ])
  const caseLinks = caseLinksOf(cases)
  const under = childrenOf(linked ?? [])
  const candidateIds = bugIdsOf(caseLinks, results, under)
  const candidates = await workItems(candidateIds, ids => wit.getWorkItems(ids, undefined, undefined, undefined, undefined, OMIT_MISSING))
  // A Bug from another project takes the category its own project gives its state.
  const elsewhere = await readOtherCategories(otherProjectTypesOf(candidates, bugTypes.types, project))
  const bugs = bugsOf(candidates, bugTypes.types, bugTypes.categories, caseLinks, results, under, TIME_ZONE, elsewhere)
  const underTest = underTestOf(candidates, bugTypes.types, bugTypes.categories, caseLinks, results, under, TIME_ZONE, elsewhere)
  const others = othersOf(candidates, bugTypes.types, results)
  // Each work item a read asked for and did not get, which was deleted or which this viewer may not
  // read, so another viewer may see a different verdict. A read that failed whole has its own note.
  const unread = unreadOf([...caseIds, ...(linked ? linkedIds : []), ...candidateIds], [...cases, ...(linked ?? []), ...candidates])

  const bugStates = bugStatesOf(bugTypes.types, bugTypes.categories)
  const defaults = defaultsFor(readyStateOf(bugTypes.types, bugTypes.categories))

  const bugIds = bugs.map(b => b.id)
  const bugStatesBefore = await optional(async () => statesBeforeOf(await workItems(bugIds, ids => wit.getWorkItems(ids, undefined, ["System.State"], since, undefined, OMIT_MISSING))),
    null, "The Bugs' states of yesterday could not be read.", notes.reads)
  const retestDefault = await defaultRead

  notes.reads = [...new Set(notes.reads)]

  const data: Loaded = {
    project,
    collectionUrl: collection,
    plans,
    facts: {
      plan: { ...info, description: descriptionOf(plan, planItem) }, suites, points, results, bugs, underTest, testLinks: testLinksOf(cases), notRunReasons: notRunReasonsOf(cases), bugStatesBefore, trend, tasks: tasksOf(linked ?? []), signoffs: [], bugStates, others, unread,
    },
    settings: defaults,
    defaults,
    entries: null,
    criteriaId: null,
    roundDatesId: null,
    roundDatesUnread: false,
    withheld: null,
    stored: { settings: storedSettings, signoffs: storedSignoffs },
    retestDefault,
    states: [...(bugStates ?? bugTypes.states)],
    notes,
    since: since.toISOString(),
    today,
    readAt,
  }
  applyRecord(data, onRecord?.entries ?? null)
  for (const name of [...bugs, ...underTest].map(b => b.state).concat(data.settings.readyForRetest)) if (name && !data.states.includes(name)) data.states.push(name)
  linkProblem = ""
  return data
}

// Reads a plan and draws it, as src/loading.ts says. A page already drawn stays on screen while it
// reads, and when it reads the same plan again it keeps its place.
const plans = planLoads<Loaded>((requested, onRun) => whileAnswering(readPlan(requested, onRun), QUIET_MS), {
  shownId: () => loaded?.facts.plan.id ?? null,
  reading: showReading,
  busy: again => showBusy(again ? "Reading the plan again." : "Reading the plan you chose."),
  progress: (done, total) => showProgress(runProgressWords(done, total)),
  show: (data, again, focus) => {
    loaded = data
    readProblem = undefined
    exportProblem = undefined
    files = new Map()
    filesReading = new Set()
    draw(focus, again)
    for (const key of casesOpen) void readFiles(key)
  },
  keep: (problem, again, focus) => {
    readProblem = problem
    draw(focus, again)
  },
  failed: words => showMessage(words, true, true),
})

// ---- Drawing ----

function view(data: Loaded): PageView {
  const set = hasNoCriteria(data) ? data.retestDefault.standing : null
  return {
    layout,
    tab,
    plans: data.plans,
    planFind,
    notes: [...data.notes.record, ...data.notes.reads],
    workItemUrl: itemUrl(data),
    projectUrl: projectUrl(data),
    project: data.project,
    organization: SDK.getHost().name,
    viewer: SDK.getUser().displayName ?? "",
    viewerId: SDK.getUser().id ?? "",
    viewerLogin: SDK.getUser().name ?? "",
    today: data.today,
    locale: navigator.language,
    timeZone: TIME_ZONE,
    signoff: signoffDraft,
    withdraw: withdrawDraft,
    cases,
    casesOpen: [...casesOpen],
    files,
    bugsOpen: [...bugsOpen],
    sinceAll,
    roundsAll,
    ownsPlan: ownsPlan(data),
    open: [...opened],
    readAt: data.readAt,
    alert: readProblem ?? exportProblem,
    retestDefault: set ? { by: set.by, at: set.at } : undefined,
  }
}

// Whether the viewer's account is the plan owner's, by the account id, so they may record round dates.
const ownsPlan = (data: Loaded) => !!data.facts.plan.ownerId && data.facts.plan.ownerId === SDK.getUser().id

const projectUrl = (data: Loaded) => `${data.collectionUrl}${encodeURIComponent(data.project)}/`

const itemUrl = (data: Loaded) => (id: number) => `${projectUrl(data)}_workitems/edit/${id}`

// Draws the cases again alone, so the box being typed in keeps its focus and the page its place. Focus
// on a case's button for its results stays on it, and focus elsewhere in the list goes to the list.
function drawCases(): void {
  if (!loaded || !current) return
  const t = caseTable(current, cases, itemUrl(loaded), projectUrl(loaded), { open: [...casesOpen], files, locale: navigator.language, timeZone: TIME_ZONE })
  const box = root().querySelector<HTMLElement>("#po-cases-box")
  const shown = root().querySelector("#po-cases-shown")
  if (box) {
    const active = document.activeElement
    const within = active instanceof HTMLElement && active !== box && box.contains(active) ? active : null
    box.innerHTML = t.html
    if (within) (caseButton(within.dataset.case) ?? box).focus()
  }
  if (shown) shown.textContent = t.words
}

const CASE_KEY = /^\d+-(\d+)$/

// Opens or closes a Bug's gap under its row, and keeps the focus on its button and the page where it was.
function toggleBugGap(id: number): void {
  if (!Number.isInteger(id) || id <= 0) return
  if (bugsOpen.has(id)) bugsOpen.delete(id)
  else bugsOpen.add(id)
  draw(`[data-action="bug-gap"][data-bug="${id}"]`, true)
}

// A case's button that opens its results, by the case's key.
const caseButton = (key: string | undefined) =>
  key && CASE_KEY.test(key) ? root().querySelector<HTMLElement>(`[data-action="case-runs"][data-case="${key}"]`) : null

// Opens or closes a case's row of results, reads the files of its results the first time it opens, and
// keeps the focus on its button.
function toggleCaseRuns(key: string): void {
  if (!CASE_KEY.test(key)) return
  if (casesOpen.has(key)) casesOpen.delete(key)
  else {
    casesOpen.add(key)
    void readFiles(key)
  }
  drawCases()
  caseButton(key)?.focus()
}

// Reads how many files are attached to each result of an open case that the page has not read yet,
// with one read for each result, and draws the cases again once they are read. A read the plan's next
// read overtakes leaves the page as it is.
async function readFiles(key: string): Promise<void> {
  const caseId = Number(CASE_KEY.exec(key)?.[1])
  if (!loaded || !current || !caseId) return
  const into = files
  const busy = filesReading
  const aside = current.rounds.aside
  const todo = (current.caseResults.get(caseId) ?? []).filter(r => !aside.has(r.runId) && !into.has(resultKey(r)) && !busy.has(resultKey(r)))
  if (!todo.length) return
  for (const r of todo) busy.add(resultKey(r))
  const tests = getClient(TestRestClient)
  const project = loaded.project
  await mapLimit(todo, READS_AT_ONCE, async r => {
    try {
      into.set(resultKey(r), (await withTimeout(tests.getTestResultAttachments(project, r.runId, r.id), FILES_TIMEOUT_MS)).length)
    } catch (error) {
      console.warn("Test Plan Overview: the files attached to a result could not be read.", error)
      into.set(resultKey(r), null)
    } finally {
      busy.delete(resultKey(r))
    }
  })
  if (into === files) drawCases()
}

// Draws the page anew. To keep its place, it stays scrolled where it was.
function draw(focus?: string, keepPlace = false): void {
  if (!loaded) return
  const y = window.scrollY
  current = overview(loaded.facts, loaded.settings, loaded.since, loaded.withheld)
  // A plan with one build and one configuration has no Builds and configurations tab.
  if (!tabsOf(current).includes(tab)) tab = "summary"
  root().classList.remove("po-busy")
  const v = view(loaded)
  root().innerHTML = pageHtml(current, v)
  // A changed verdict is said in a region outside the page, which each drawing leaves in place, so a
  // screen reader hears it.
  const now = { plan: loaded.facts.plan.id, line: verdictLine(current, v) }
  const said = document.getElementById("po-said")
  if (said) said.textContent = verdictNews(seen, now)
  seen = now
  chartWatch?.disconnect()
  const shown = current
  chartWatch = fitChart(root().querySelector(".po-chart"), width => trendFigure(shown, navigator.language, TIME_ZONE, width))
  if (focus) root().querySelector<HTMLElement>(focus)?.focus({ preventScroll: keepPlace })
  if (keepPlace) window.scrollTo(0, y)
}

// The project's retest default in one sentence: the state, who set it and when, what a plan with no
// exit criteria of its own uses without one, or why the page cannot tell.
function defaultSentence(data: Loaded): string {
  const { standing, problems } = data.retestDefault
  if (standing) return defaultWords({ ...standing, when: timeWords(standing.at, navigator.language, TIME_ZONE) }, data.defaults.readyForRetest)
  return problems[0] ?? defaultWords(null, data.defaults.readyForRetest)
}

// Draws the exit criteria form, and takes the viewer to the first field a problem is about, or else to
// the field given.
function drawEditor(draft: CriteriaDraft, problems: string[] = [], focus = FIRST_FIELD, invalid: string[] = []): void {
  if (!loaded) return
  root().classList.remove("po-busy")
  const known = loaded.facts.bugStates
  root().innerHTML = editorHtml(draft, { planName: loaded.facts.plan.name, states: known ?? loaded.states, known: !!known, problems, invalid, projectDefault: defaultSentence(loaded) })
  root().querySelector<HTMLElement>(invalid.length ? `[name="${invalid[0]}"]` : problems.length && !draft.rows.length ? '[data-action="add-criterion"]' : focus)?.focus()
}

// Draws the form for the project's retest default, and takes the viewer to its field.
function drawDefault(typed: string, problems: string[] = [], invalid: string[] = []): void {
  if (!loaded) return
  root().classList.remove("po-busy")
  const known = loaded.facts.bugStates
  root().innerHTML = retestDefaultHtml(typed, { states: known ?? loaded.states, known: !!known, problems, invalid, now: defaultSentence(loaded) })
  root().querySelector<HTMLElement>('[name="ready"]')?.focus()
}

// Draws the form for the plan's round dates, and takes the viewer to the first field a problem is about,
// or else to the field given, or to the button that adds a round when the form holds none.
function drawRoundDates(draft: RoundDatesDraft, problems: string[] = [], focus = FIRST_FIELD, invalid: string[] = []): void {
  if (!loaded) return
  root().classList.remove("po-busy")
  const recorded = loaded.facts.roundDates?.timeZone
  root().innerHTML = roundDatesHtml(draft, {
    planName: loaded.facts.plan.name, timeZone: TIME_ZONE, problems, invalid,
    ...(recorded && recorded !== TIME_ZONE ? { recordedZone: recorded } : {}),
    namesAside: current?.rounds.by === "names",
  })
  const to = invalid.length ? `[name="${invalid[0]}"]` : focus
  ;(root().querySelector<HTMLElement>(to) ?? root().querySelector<HTMLElement>('[data-action="add-round"]'))?.focus()
}

// Takes the viewer back from the form for the project's retest default to the exit criteria form as
// they left it, at the button that opened it.
function backToCriteria(): void {
  if (!loaded) return
  const draft = criteriaDraft ?? draftOf(loaded.settings)
  criteriaDraft = undefined
  drawEditor(draft, [], '[data-action="default-edit"]')
}

// Dark themes get the page's own darker steps of its outcome colors.
function followTheme(): void {
  document.body.classList.toggle("po-dark", isDarkBackground(getComputedStyle(document.body).backgroundColor))
}

function busy(form: HTMLFormElement, text: string): void {
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')
  if (button) {
    button.disabled = true
    button.textContent = text
  }
}

// ---- Saving ----

async function saveCriteria(form: HTMLFormElement): Promise<void> {
  if (!loaded || saving) return
  const draft = readDraft(new FormData(form))
  const { settings, problems, invalid } = settingsOf(draft, loaded.facts.bugStates)
  if (!settings) return drawEditor(draft, problems, undefined, invalid)
  saving = true
  busy(form, "Saving")
  const data = loaded
  const entry = criteriaEntry(settings)
  let step: "reading" | "recording" = "reading"
  try {
    // Each try reads the record afresh. A save over criteria someone else changed meanwhile stops
    // before the work item records it, and the work item refuses the entry when it changed after the read.
    for (let tries = 1; ; tries++) {
      step = "reading"
      const read = await readRecordNow(data)
      const latest = readRecord(read.entries)
      if (latest.criteriaId !== data.criteriaId) {
        // Criteria the same as these, such as a save whose answer came too late, need no second entry.
        // An entry the page cannot read is never the same, so the save records these over it.
        if (!latest.criteriaUnread && criteriaEntry(latest.settings) === entry) {
          applyRecord(data, read.entries)
          break
        }
        return takeNewer(data, draft, read.entries, [THEIRS])
      }
      step = "recording"
      try {
        applyRecord(data, await recordOnPlan(data, entry, read))
        break
      } catch (error) {
        // A refused entry is tried again when the work item changed since the read for another reason.
        const now = await readRecordNow(data).catch(() => null)
        if (tries < 3 && now && now.rev !== read.rev) continue
        throw error
      }
    }
    draw('[data-action="edit"]')
  } catch (error) {
    const why = messageOf(error)
    drawEditor(draft, [{
      reading: `The exit criteria were not saved, because the record of the plan's work item could not be read: ${why}`,
      recording: `The exit criteria were not saved, because the plan's work item could not record the change: ${why}`,
    }[step]])
  } finally {
    saving = false
  }
}

const THEIRS = "Someone else saved this plan's exit criteria while you edited them. Save again to replace theirs with yours, or cancel to see theirs."

const ROUND_DATES_THEIRS = "The plan's round dates changed on the record while you edited them. Save again to replace them with yours, or cancel to see them."

// Records the plan's round dates in the Discussion of its work item, as the criteria are recorded. Each
// try reads the record afresh: a save over round dates recorded meanwhile stops before the work item
// records it, and the work item refuses the entry when it changed after the read.
async function saveRoundDates(form: HTMLFormElement): Promise<void> {
  if (!loaded || saving) return
  const draft = readRoundDatesDraft(new FormData(form))
  const { dates, problems, invalid } = roundDatesOf(draft, TIME_ZONE)
  if (!dates) return drawRoundDates(draft, problems, undefined, invalid)
  saving = true
  busy(form, "Saving")
  const data = loaded
  const entry = roundDatesEntry(dates)
  let step: "reading" | "recording" = "reading"
  try {
    for (let tries = 1; ; tries++) {
      step = "reading"
      const read = await readRecordNow(data)
      const latest = readRecord(read.entries, data.defaults, data.facts.plan.ownerId)
      if (latest.roundDatesId !== data.roundDatesId) {
        // Round dates the same as these need no second entry. An entry the page cannot read is never
        // the same, so the save records these over it.
        if (!latest.roundDatesUnread && roundDatesEntry(latest.roundDates ?? { timeZone: "", windows: [] }) === entry) {
          applyRecord(data, read.entries)
          break
        }
        applyRecord(data, read.entries)
        return drawRoundDates(draft, [ROUND_DATES_THEIRS])
      }
      step = "recording"
      try {
        applyRecord(data, await recordOnPlan(data, entry, read))
        break
      } catch (error) {
        const now = await readRecordNow(data).catch(() => null)
        if (tries < 3 && now && now.rev !== read.rev) continue
        throw error
      }
    }
    draw('[data-action="round-dates"]')
  } catch (error) {
    const why = messageOf(error)
    drawRoundDates(draft, [{
      reading: `The round dates were not saved, because the record of the plan's work item could not be read: ${why}`,
      recording: `The round dates were not saved, because the plan's work item could not record the change: ${why}`,
    }[step]])
  } finally {
    saving = false
  }
}

// Takes the record with the criteria someone else saved, so a second save replaces them knowingly.
function takeNewer(data: Loaded, draft: CriteriaDraft, entries: RecordEntry[], problems: string[]): void {
  applyRecord(data, entries)
  drawEditor(draft, problems)
}

const DEFAULT_THEIRS = "Someone else changed the project's retest default while you edited it. Save again to replace theirs with yours, or cancel to keep theirs."

// The criteria form held meanwhile takes the default the plan now uses, whether this save or someone
// else's put it in place, where it showed the one the plan used by default.
function followDefault(data: Loaded, before: string): void {
  if (criteriaDraft && hasNoCriteria(data)) criteriaDraft = draftAfterDefault(criteriaDraft, before, data.settings.readyForRetest)
}

// Records the project's retest default in the Discussion of this plan's work item, where it is the newest
// entry that sets it. Each try reads the record and the default afresh: a save over a default someone
// else changed meanwhile stops before the work item records it, and the work item refuses the entry when
// it changed after the read. When the page cannot tell what the default is now, it records the entry,
// since the newest entry decides either way.
async function saveRetestDefault(form: HTMLFormElement): Promise<void> {
  if (!loaded || saving) return
  const typed = readDefaultDraft(new FormData(form))
  const ready = readyStateFrom(typed, loaded.facts.bugStates)
  if (ready.state === null) return drawDefault(typed, [ready.problem], ["ready"])
  saving = true
  busy(form, "Saving")
  const data = loaded
  const planId = data.facts.plan.id
  const before = data.settings.readyForRetest
  const entry = retestDefaultEntry(ready.state)
  const unsearched: DefaultRead = { standing: null, known: false, latest: null, problems: [DEFAULT_UNSEARCHED] }
  let step: "reading" | "recording" = "reading"
  try {
    for (let tries = 1; ; tries++) {
      step = "reading"
      const read = await readRecordNow(data)
      const now = await withTimeout(readRetestDefault(data.project, planId, read.entries), SAVE_TIMEOUT_MS).catch(() => unsearched)
      if (now.known && data.retestDefault.known && !sameLatest(now.latest, data.retestDefault.latest)) {
        data.retestDefault = now
        applyRecord(data, read.entries)
        // A default the same as this one, such as a save whose answer came too late, needs no second entry.
        if (now.standing?.readyForRetest === ready.state) break
        followDefault(data, before)
        return drawDefault(typed, [DEFAULT_THEIRS])
      }
      step = "recording"
      try {
        const entries = await recordOnPlan(data, entry, read)
        // The entry just made is newer than any the search could find, so when the search fails, runs out
        // of time or cannot tell which entry is latest, the plan's own record decides.
        const after = await withTimeout(readRetestDefault(data.project, planId, entries), SAVE_TIMEOUT_MS).catch(() => unsearched)
        data.retestDefault = after.known || !entries
          ? after
          : await projectDefault({ item: planId, entries }, [], () => Promise.resolve([]))
        applyRecord(data, entries)
        break
      } catch (error) {
        // A refused entry is tried again when the work item changed since the read for another reason.
        const again = await readRecordNow(data).catch(() => null)
        if (tries < 3 && again && again.rev !== read.rev) continue
        throw error
      }
    }
    followDefault(data, before)
    backToCriteria()
  } catch (error) {
    const why = messageOf(error)
    drawDefault(typed, [{
      reading: `The project's retest default was not saved, because the record of the plan's work item could not be read: ${why}`,
      recording: `The project's retest default was not saved, because the plan's work item could not record the change: ${why}`,
    }[step]])
  } finally {
    saving = false
  }
}

// The exit criteria a sign-off records as not met, or null while the page cannot read them.
const shownCriteria = (o: Overview) => (o.gonogo.withheld ? null : o.criteria)

// The decision the viewer chose in the sign-off form, or undefined when they chose none.
const decisionOf = (value: unknown): Decision | undefined => (value === "go" || value === "noGo" ? value : undefined)

// Checks the sign-off form, then asks the viewer to check what the sign-off records before it is recorded.
function signOff(form: HTMLFormElement): void {
  if (!loaded || !current || saving) return
  const values = new FormData(form)
  const decision = decisionOf(values.get("decision"))
  const role = String(values.get("role") ?? "")
  const note = String(values.get("note") ?? "")
  const made = makeSignoff({ name: SDK.getUser().displayName ?? "", role, note, decision }, new Date().toISOString(), shownCriteria(current), current.counts, current.review)
  signoffDraft = made.signoff ? { decision, role, note, problems: [], confirm: true } : { decision, role, note, problems: made.problems }
  draw(made.signoff ? '[data-form="signoff-confirm"] button[type="submit"]' : decision ? '[name="role"]' : '[name="decision"]')
}

// Records the sign-off the viewer checked, on the numbers as they stand now.
async function recordSignoff(form: HTMLFormElement): Promise<void> {
  if (!loaded || !current || saving || !signoffDraft) return
  const { decision, role, note } = signoffDraft
  const made = makeSignoff({ name: SDK.getUser().displayName ?? "", role, note, decision }, new Date().toISOString(), shownCriteria(current), current.counts, current.review)
  if (!made.signoff) {
    signoffDraft = { decision, role, note, problems: made.problems }
    return draw('[name="role"]')
  }
  saving = true
  busy(form, "Recording the sign-off")
  const data = loaded
  try {
    // Each sign-off is an entry of its own, so one made by someone else meanwhile is kept too.
    applyRecord(data, await recordOnPlan(data, signoffEntry(made.signoff)))
    signoffDraft = undefined
    draw('[data-action="print"]')
  } catch (error) {
    signoffDraft = { decision, role, note, problems: [`The sign-off was not saved, because the plan's work item could not record it: ${messageOf(error)}`] }
    draw('[name="role"]')
  } finally {
    saving = false
  }
}

// Whether the viewer's sign-off in this comment still stands on the record.
const standsAsMine = (entries: RecordEntry[], id: number) =>
  readRecord(entries).signoffs.some(s => s.id === id && !s.replaced && !s.withdrawn && madeBy(s, SDK.getUser().id, SDK.getUser().name))

const GONE = "Nothing was withdrawn, because your sign-off was replaced or withdrawn meanwhile. The list shows what changed it."

// Withdraws the viewer's sign-off, with the reason they gave.
async function withdraw(form: HTMLFormElement): Promise<void> {
  if (!loaded || saving || !withdrawDraft) return
  const { id } = withdrawDraft
  const reason = String(new FormData(form).get("reason") ?? "")
  const made = makeWithdrawal({ name: SDK.getUser().displayName ?? "", reason })
  if (!made.withdrawal) {
    withdrawDraft = { id, reason, problems: made.problems }
    return draw('[name="reason"]')
  }
  saving = true
  busy(form, "Withdrawing")
  const data = loaded
  const entry = withdrawalEntry(made.withdrawal)
  let step: "reading" | "recording" = "reading"
  try {
    // Each try reads the record afresh and records the withdrawal only while the sign-off shown still
    // stands, and the work item refuses it when it changed after that read.
    for (let tries = 1; ; tries++) {
      step = "reading"
      const read = await readRecordNow(data)
      if (!standsAsMine(read.entries, id)) {
        applyRecord(data, read.entries)
        withdrawDraft = undefined
        signoffDraft = { decision: signoffDraft?.decision, role: signoffDraft?.role ?? "", note: signoffDraft?.note ?? "", problems: [GONE] }
        return draw('[name="role"]')
      }
      step = "recording"
      try {
        applyRecord(data, await recordOnPlan(data, entry, read))
        break
      } catch (error) {
        const now = await readRecordNow(data).catch(() => null)
        if (tries < 3 && now && now.rev !== read.rev) continue
        throw error
      }
    }
    withdrawDraft = undefined
    draw('[data-action="print"]')
  } catch (error) {
    const why = messageOf(error)
    withdrawDraft = {
      id, reason,
      problems: [step === "reading"
        ? `The sign-off was not withdrawn, because the record of the plan's work item could not be read: ${why}`
        : `The sign-off was not withdrawn, because the plan's work item could not record it: ${why}`],
    }
    draw('[name="reason"]')
  } finally {
    saving = false
  }
}

async function saveView(value: Layout): Promise<void> {
  try {
    await (await dataManager()).setValue(VIEW_KEY, value, { scopeType: "User" })
  } catch (error) {
    console.warn("Test Plan Overview could not save your choice of view.", error)
  }
}

async function readView(): Promise<Layout> {
  try {
    return readLayout(await (await dataManager()).getValue<string>(VIEW_KEY, { scopeType: "User", defaultValue: "page" }))
  } catch {
    return "page"
  }
}

// ---- Controls ----

function showTab(next: TabId, replace = false): void {
  tab = next
  draw(`#po-tab-${next}`)
  keepTabInUrl(replace)
}

// Takes the viewer to a section's heading, which holds the focus until the viewer moves on.
function goToSection(id: SectionId, keepPlace = false): void {
  const heading = root().querySelector<HTMLElement>(`#po-h-${id}`)
  if (!heading) return
  heading.setAttribute("tabindex", "-1")
  if (!keepPlace) heading.scrollIntoView({ block: "start" })
  heading.focus({ preventScroll: true })
}

// Shows the whole list behind a short one in the band: its tab in the tab view, or its section.
function showSection(id: SectionId): void {
  if (layout === "tabs") showTab(id)
  else goToSection(id)
}

// Shows the cases with an outcome, from a count on the go/no-go or its legend: opens the list of
// cases, on the Outcomes tab in the tab view, and takes the viewer to its filter.
function showCases(outcome: CaseFilter["outcome"]): void {
  cases = { ...ANY_CASE, outcome }
  opened.add("cases")
  if (layout === "tabs") tab = "outcomes"
  draw()
  keepTabInUrl(false)
  const filter = root().querySelector<HTMLElement>('[data-cases="outcome"]')
  filter?.scrollIntoView({ block: "start" })
  filter?.focus({ preventScroll: true })
}

// Writes the Word report or the Excel workbook of the plan as the page last read it, and hands the file
// to the browser to download. A file the page cannot write is said in the page's alert.
function exportPlan(kind: ExportKind): void {
  if (!loaded || !current) return
  try {
    download(exportFile(kind, current, view(loaded), SDK.getExtensionContext().version, new Date()))
    if (exportProblem === undefined) return
    exportProblem = undefined
  } catch (error) {
    exportProblem = writeFailureWords(error, kind === "report" ? "the Word report" : "the Excel workbook")
  }
  draw(`[data-action="export-${kind}"]`, true)
}

// Hands a file to the browser to download under its own name.
function download(file: ExportFile): void {
  const url = URL.createObjectURL(new Blob([file.bytes], { type: file.type }))
  const link = document.createElement("a")
  link.href = url
  link.download = file.name
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  // The browser holds the file once its download starts; a minute leaves room for a slow start.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function onClick(event: MouseEvent): void {
  const button = (event.target as HTMLElement).closest("button")
  if (button?.dataset.action === "retry") {
    void plans.retry()
    return
  }
  if (!button || !loaded) return
  const form = button.closest("form") as HTMLFormElement | null
  const action = button.dataset.action
  if (button.dataset.layout === "page" || button.dataset.layout === "tabs") {
    layout = button.dataset.layout
    draw(`[data-layout="${layout}"]`)
    void saveView(layout)
  } else if (button.dataset.tab !== undefined && isTabId(button.dataset.tab)) {
    showTab(button.dataset.tab)
  } else if (action === "filter" && isCaseOutcome(button.dataset.outcome)) {
    showCases(button.dataset.outcome)
  } else if (action === "section" && isTabId(button.dataset.section) && button.dataset.section !== "summary") {
    showSection(button.dataset.section)
  } else if (action === "since-all") {
    sinceAll = true
    draw(undefined, true)
    goToSection("since", true)
  } else if (action === "case-runs" && button.dataset.case) {
    toggleCaseRuns(button.dataset.case)
  } else if (action === "bug-gap") {
    toggleBugGap(Number(button.dataset.bug))
  } else if (action === "rounds-all") {
    roundsAll = true
    draw(undefined, true)
    goToSection("rounds", true)
  } else if (action === "refresh") {
    if (plans.isReading()) return
    void plans.load(loaded.facts.plan.id, '[data-action="refresh"]')
  } else if (action === "export-report" || action === "export-workbook") {
    exportPlan(action === "export-report" ? "report" : "workbook")
  } else if (action === "edit") {
    criteriaDraft = undefined
    drawEditor(draftOf(loaded.settings))
  } else if (action === "print") {
    window.print()
  } else if (action === "signoff-back" && signoffDraft) {
    signoffDraft = { ...signoffDraft, problems: [], confirm: false }
    draw('[name="role"]')
  } else if (action === "withdraw" && !saving) {
    const id = Number(button.dataset.entry)
    if (!Number.isInteger(id)) return
    withdrawDraft = { id, reason: "", problems: [] }
    draw('[name="reason"]')
  } else if (action === "withdraw-cancel" && withdrawDraft) {
    const id = withdrawDraft.id
    withdrawDraft = undefined
    draw(`[data-action="withdraw"][data-entry="${id}"]`)
  } else if (form && action === "default-edit" && !saving) {
    criteriaDraft = readDraft(new FormData(form))
    drawDefault(loaded.retestDefault.standing?.readyForRetest ?? loaded.defaults.readyForRetest)
  } else if (action === "default-cancel" && !saving) {
    backToCriteria()
  } else if (action === "cancel") {
    criteriaDraft = undefined
    draw('[data-action="edit"]')
  } else if (action === "defaults") {
    drawEditor(draftOf(withRetestDefault(loaded.defaults, true, loaded.retestDefault.standing)))
  } else if (form && action === "add-criterion") {
    const draft = readDraft(new FormData(form))
    draft.rows.push({ kind: "failed", value: "0" })
    drawEditor(draft, [], `[name="kind-${draft.rows.length - 1}"]`)
  } else if (action === "round-dates" && !saving && ownsPlan(loaded)) {
    drawRoundDates(roundDatesDraftOf(loaded.facts.roundDates ?? null))
  } else if (action === "round-dates-cancel" && !saving) {
    draw('[data-action="round-dates"]')
  } else if (form && action === "add-round") {
    const draft = readRoundDatesDraft(new FormData(form))
    draft.rows.push({ first: "", last: "" })
    drawRoundDates(draft, [], `[name="first-${draft.rows.length - 1}"]`)
  } else if (form && action === "remove-round") {
    const draft = readRoundDatesDraft(new FormData(form))
    const index = Number(button.dataset.index)
    draft.rows = draft.rows.filter((_, i) => i !== index)
    drawRoundDates(draft, [], draft.rows.length ? `[name="first-${Math.min(index, draft.rows.length - 1)}"]` : '[data-action="add-round"]')
  } else if (form && action === "remove-criterion") {
    const draft = readDraft(new FormData(form))
    const index = Number(button.dataset.index)
    draft.rows = draft.rows.filter((_, i) => i !== index)
    drawEditor(draft, [], draft.rows.length ? `[name="kind-${Math.min(index, draft.rows.length - 1)}"]` : '[data-action="add-criterion"]')
  }
}

function onInput(event: Event): void {
  const box = event.target as HTMLElement
  if (!(box instanceof HTMLInputElement)) return
  if (box.hasAttribute("data-plan-find")) {
    planFind = box.value
    return findPlan(planFind)
  }
  if (box.dataset.cases !== "text") return
  cases = { ...cases, text: box.value }
  drawCases()
}

// Narrows the picker to the plans the find box names, and says how many it found.
function findPlan(query: string): void {
  const select = root().querySelector<HTMLSelectElement>("[data-plan]")
  const count = root().querySelector("#po-plan-count")
  if (!loaded || !select) return
  select.innerHTML = planOptionsHtml(loaded.plans, loaded.facts.plan, query)
  if (count) count.textContent = query.trim() ? planMatchWords(plansMatching(loaded.plans, query).length) : ""
}

// The picker opens a plan reached by its keys only once the viewer pauses or presses Enter, and does not
// open again the plan already shown. A key that steps through it sets pickerKeyed until it is let go.
const picker = pickerPace(planId => {
  if (planId !== loaded?.facts.plan.id) choosePlan(planId)
})
let pickerKeyed = false
const STEP_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"])

// Opens the plan chosen, from the picker or the find box.
function choosePlan(planId: number): void {
  if (!Number.isInteger(planId) || planId <= 0) return
  signoffDraft = undefined
  withdrawDraft = undefined
  criteriaDraft = undefined
  cases = ANY_CASE
  casesOpen.clear()
  bugsOpen.clear()
  sinceAll = false
  roundsAll = false
  void keepPlanInUrl(planId)
  void plans.load(planId, "[data-plan]")
}

// Keeps which parts the viewer opened, by their data-keep key. A details element's toggle event does
// not bubble, so the page listens for it on the way down.
function onToggle(event: Event): void {
  const part = event.target
  const key = part instanceof HTMLDetailsElement ? part.dataset.keep : undefined
  if (!key || !(part instanceof HTMLDetailsElement)) return
  if (part.open) opened.add(key)
  else opened.delete(key)
}

function onChange(event: Event): void {
  const select = event.target as HTMLElement
  if (!(select instanceof HTMLSelectElement)) return
  if (select.dataset.cases === "outcome" && isCaseOutcome(select.value)) {
    cases = { ...cases, outcome: select.value }
    return drawCases()
  }
  if (select.dataset.cases === "sort" && isCaseSort(select.value)) {
    cases = { ...cases, sort: select.value }
    return drawCases()
  }
  if (!select.hasAttribute("data-plan")) return
  const planId = Number(select.value)
  return pickerKeyed ? picker.stepped(planId) : picker.picked(planId)
}

function onSubmit(event: Event): void {
  const form = event.target as HTMLFormElement
  event.preventDefault()
  if (form.dataset.form === "criteria") void saveCriteria(form)
  else if (form.dataset.form === "signoff") signOff(form)
  else if (form.dataset.form === "signoff-confirm") void recordSignoff(form)
  else if (form.dataset.form === "withdraw") void withdraw(form)
  else if (form.dataset.form === "retest-default") void saveRetestDefault(form)
  else if (form.dataset.form === "round-dates") void saveRoundDates(form)
}

// Escape closes the exit criteria form and the round dates form, as Cancel does, wherever the focus is,
// and takes the viewer back to its button; from the form for the project's retest default it goes back
// to the exit criteria form. Enter in the find box opens the one plan it found, or else takes the viewer to the
// picker, and Enter in the picker opens the plan its keys moved it to. Arrow keys, Home and End move
// between the tabs, as a tab list does.
function onKeyDown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement
  if (target instanceof HTMLSelectElement && target.hasAttribute("data-plan")) {
    // Alt with an arrow, or Space, opens the list, where a pick opens at once. A letter steps to the
    // next plan it starts.
    pickerKeyed = !event.altKey && (STEP_KEYS.has(event.key) || (event.key.length === 1 && event.key !== " "))
    if (event.key === "Enter") picker.flush()
  }
  if (event.key === "Enter" && target instanceof HTMLInputElement && target.hasAttribute("data-plan-find") && loaded) {
    event.preventDefault()
    const found = plansMatching(loaded.plans, target.value)
    if (target.value.trim() && found.length === 1 && found[0].id !== loaded.facts.plan.id) return choosePlan(found[0].id)
    return root().querySelector<HTMLElement>("[data-plan]")?.focus()
  }
  if (event.key === "Escape" && !event.defaultPrevented && !saving && root().querySelector('form[data-form="retest-default"]')) {
    event.preventDefault()
    return backToCriteria()
  }
  if (event.key === "Escape" && !event.defaultPrevented && !saving && root().querySelector('form[data-form="criteria"]')) {
    event.preventDefault()
    return draw('[data-action="edit"]')
  }
  if (event.key === "Escape" && !event.defaultPrevented && !saving && root().querySelector('form[data-form="round-dates"]')) {
    event.preventDefault()
    return draw('[data-action="round-dates"]')
  }
  if ((event.target as HTMLElement).getAttribute("role") !== "tab") return
  const tabs = current ? tabsOf(current) : TABS
  const i = tabs.indexOf(tab)
  const moves: Record<string, number> = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }
  const next = moves[event.key]
  if (next === undefined) return
  event.preventDefault()
  showTab(tabs[next], true)
}

async function main(): Promise<void> {
  // Every request of the page, the SDK's included, waits as Azure DevOps asks and goes again when refused.
  window.fetch = pacedFetch(window.fetch.bind(window), ms => showProgress(waitWords(ms)))
  await SDK.init({ loaded: false, applyTheme: true })
  await SDK.ready()
  followTheme()
  window.addEventListener("themeApplied", followTheme)
  const page = root()
  page.addEventListener("click", onClick)
  page.addEventListener("change", onChange)
  page.addEventListener("input", onInput)
  page.addEventListener("toggle", onToggle, true)
  page.addEventListener("submit", onSubmit)
  document.addEventListener("keydown", onKeyDown)
  document.addEventListener("keyup", () => { pickerKeyed = false })
  const [view, query, hash] = await Promise.all([readView(), queryValues(), hashValue()])
  layout = view
  tab = tabInUrl = tabOfHash(hash) ?? "summary"
  void navigation()
    .then(nav => nav.onHashChanged(() => void followTabInUrl()))
    .catch((error: unknown) => console.warn("Test Plan Overview could not follow the URL's hash.", error))
  linkProblem = planLinkProblemOf(query)
  const first = plans.load(planIdOf(query))
  await Promise.race([first, new Promise(resolve => setTimeout(resolve, SHOW_PAGE_AFTER_MS))])
  await SDK.notifyLoadSucceeded()
  await first
}

void main().catch(async (error: unknown) => {
  const text = messageOf(error)
  showMessage(`Test Plan Overview could not load: ${text}`, true)
  await SDK.notifyLoadFailed(text)
})
