// Reads one test plan by REST, read-only, and prints what Test Plan Overview counts for it, through the
// page's own adapters and go/no-go: the Bugs the plan found and those it tests, under the 1.0.0 rule
// and under the current rule, the work items outside the Bug category, those it could not read, the
// Bugs under test that a failing case tests, the outcomes, the go/no-go, the runs that only record
// again what other runs recorded, the rounds and the Builds table. It changes nothing: it sends GET requests and,
// for the work items linked to the test results, the read-only query that takes its links by POST. It
// prints ids, types, counts and times, never titles or names.
//
//   npm run plan-check -- https://dev.azure.com/<organization> <project> <plan id> [<plan id> ...]
//
// It reads a token from ADO_TOKEN (a bearer token, such as `az account get-access-token` gives for
// the resource 499b84ac-1321-427f-aa17-267ca6975798) or a personal access token from ADO_PAT or
// AZURE_DEVOPS_EXT_PAT. The token needs read access to test plans and work items.

import {
  bugIdsOf, bugsOf, caseLinksOf, childrenOf, chunks, linkedIdsOf, mapLimit, othersOf, planInfoOf, pointsOf, resultsOf, suitesOf, testLinksOf, underTestOf,
  unreadOf,
  type PlanLike, type PointLike, type ResultLike, type SuiteLike, type WorkItemLike,
} from "../src/adapt"
import { runsSince } from "../src/changes"
import { DEFAULT_SETTINGS, type PlanSettings } from "../src/gonogo"
import { caseRuns, countOutcomes, pushTo, type Bug, type Result } from "../src/model"
import { overview, type PlanFacts } from "../src/overview"
import { withLinkedItems, type LinkedItems } from "../src/reads"
import { entriesOf, needsVersions, readRecord, RECORD_UNREAD, verdictWithheld } from "../src/record"
import { roundOfName, type RoundDates } from "../src/rounds"

declare const process: { argv: string[]; env: Record<string, string | undefined>; exitCode?: number }

const API = "api-version=7.1"
const READS_AT_ONCE = 6
const RUN_PAGE = 100
const RESULT_PAGE = 200
const ID_BATCH = 200
const MAX_PAGES = 200
const COMMENTS_PAGE = 200
// The comments of a work item are a preview in REST 7.1, and the versions of a comment an earlier one.
const COMMENTS_API = "api-version=7.1-preview.4"
const VERSIONS_API = "api-version=7.1-preview.1"
const DAY_MS = 86_400_000
// The time zone of the machine it runs on, in which it reads each day, as the page does in the viewer's.
const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone
const TEST_RESULT = /^vstfs:\/\/\/TestManagement\/TcmResult\//i

interface Answer { status: number; body: any; continuation: string | null }

function authorization(): string | null {
  const token = process.env.ADO_TOKEN
  if (token) return `Bearer ${token}`
  const pat = process.env.ADO_PAT ?? process.env.AZURE_DEVOPS_EXT_PAT
  return pat ? `Basic ${btoa(`:${pat}`)}` : null
}

async function get(url: string, auth: string): Promise<Answer> {
  const response = await fetch(url, { method: "GET", headers: { Authorization: auth, Accept: "application/json" } })
  const text = await response.text()
  let body: any = null
  try { body = text ? JSON.parse(text) : null } catch { body = null }
  return { status: response.status, body, continuation: response.headers.get("x-ms-continuationtoken") }
}

async function must(url: string, auth: string): Promise<Answer> {
  const answer = await get(url, auth)
  if (answer.status !== 200) throw new Error(`GET ${url.split("?")[0]} answered ${answer.status}.`)
  return answer
}

// The work items linked to these links, by the one query that reads by POST and changes nothing.
async function linkedTo(base: string, links: string[], auth: string): Promise<LinkedItems> {
  const url = `${base}/_apis/wit/artifacturiquery?${API}`
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: auth, Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ artifactUris: links }),
  })
  if (response.status !== 200) throw new Error(`POST ${url.split("?")[0]} answered ${response.status}.`)
  return (await response.json()) as LinkedItems
}

// Every item of a list that pages by continuation token.
async function allPages<T>(url: string, auth: string): Promise<T[]> {
  const all: T[] = []
  let token: string | null = null
  for (let page = 0; page < MAX_PAGES; page++) {
    const answer: Answer = await must(token ? `${url}&continuationToken=${encodeURIComponent(token)}` : url, auth)
    all.push(...(answer.body?.value ?? []))
    token = answer.continuation
    if (!token) break
  }
  return all
}

// Every item of a list that pages by $skip and $top.
async function allSkipped<T>(url: string, size: number, auth: string): Promise<T[]> {
  const all: T[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const batch: T[] = (await must(`${url}&$skip=${page * size}&$top=${size}`, auth)).body?.value ?? []
    all.push(...batch)
    if (batch.length < size) break
  }
  return all
}

// The comments of a work item, deleted ones included, which page by a continuation token in the body.
async function allComments(base: string, workItemId: number, auth: string): Promise<unknown[]> {
  const all: unknown[] = []
  let token: string | null = null
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = `${base}/_apis/wit/workItems/${workItemId}/comments?includeDeleted=true&$top=${COMMENTS_PAGE}&${COMMENTS_API}`
    const body: any = (await must(token ? `${url}&continuationToken=${encodeURIComponent(token)}` : url, auth)).body
    if (Array.isArray(body?.comments)) all.push(...body.comments)
    else if (body?.count !== 0) throw new Error("the comments of the plan's work item came in a form it cannot read.")
    token = typeof body?.continuationToken === "string" && body.continuationToken ? body.continuationToken : null
    if (!token) return all
  }
  throw new Error(`the plan's work item has more than ${MAX_PAGES * COMMENTS_PAGE} comments.`)
}

async function workItems(base: string, ids: number[], auth: string): Promise<(WorkItemLike | null)[]> {
  const batches = await mapLimit(chunks(ids, ID_BATCH), READS_AT_ONCE, async batch =>
    (await must(`${base}/_apis/wit/workitems?ids=${batch.join(",")}&$expand=relations&errorPolicy=omit&${API}`, auth)).body?.value ?? [])
  return batches.flat()
}

async function bugTypes(base: string, auth: string) {
  const category = (await must(`${base}/_apis/wit/workitemtypecategories/Microsoft.BugCategory?${API}`, auth)).body
  const types: string[] = (category?.workItemTypes ?? []).map((t: { name?: string }) => t.name).filter(Boolean)
  const categories = new Map<string, Map<string, string>>()
  for (const type of types) {
    const states = (await must(`${base}/_apis/wit/workitemtypes/${encodeURIComponent(type)}/states?${API}`, auth)).body?.value ?? []
    categories.set(type, new Map(states.map((s: { name: string; category: string }) => [s.name, s.category])))
  }
  return { types: new Set(types), categories }
}

// What the record of the plan's work item holds, as the page reads it.
interface Recorded {
  settings: PlanSettings
  note: string
  withheld: string | null
  roundDates: RoundDates | null
  roundsNote: string
}

// The round dates on the record in words: where they come from and each round's days.
function roundsNoteOf(record: { roundDates: RoundDates | null; roundDatesId: number | null; roundDatesUnread: boolean }): string {
  if (record.roundDatesId === null) return "none the plan's owner recorded"
  const from = `comment ${record.roundDatesId} on the plan's work item`
  if (record.roundDatesUnread) return `${from} cannot be read, so no run falls in a round by date`
  if (!record.roundDates) return `cleared by ${from}`
  return `read from ${from}, whole days in ${record.roundDates.timeZone}: ${record.roundDates.windows.map(w => `round ${w.round} ${w.first} to ${w.last}`).join(", ")}`
}

// The plan's exit criteria and round dates, read from the record of its work item as the page reads
// them, and why the page gives no verdict when it cannot read them. Only the owner's round dates count.
async function recordedSettings(base: string, planId: number, auth: string, ownerId: string | undefined): Promise<Recorded> {
  let entries
  try {
    const comments = await allComments(base, planId, auth)
    const changed = comments.filter(needsVersions) as { id: number }[]
    const lists = await mapLimit(changed, READS_AT_ONCE, async c => (await must(`${base}/_apis/wit/workItems/${planId}/comments/${c.id}/versions?${VERSIONS_API}`, auth)).body)
    entries = entriesOf(comments, new Map(changed.map((c, i) => [c.id, lists[i]])))
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error)
    return { settings: DEFAULT_SETTINGS, note: `could not be read (${why}), so no verdict shows`, withheld: RECORD_UNREAD, roundDates: null, roundsNote: "could not be read" }
  }
  const record = readRecord(entries, DEFAULT_SETTINGS, ownerId)
  const withheld = verdictWithheld(entries, record)
  const rounds = { roundDates: record.roundDates, roundsNote: roundsNoteOf(record) }
  if (record.criteriaId === null) return { settings: DEFAULT_SETTINGS, note: "none on the record of the plan's work item, so the defaults apply", withheld, ...rounds }
  const from = `comment ${record.criteriaId} on the plan's work item`
  if (withheld) return { settings: record.settings, note: `${from} cannot be read, so no verdict shows`, withheld, ...rounds }
  return { settings: record.settings, note: record.problems.length ? `read from ${from}, with problems: ${record.problems.join(" ")}` : `read from ${from}`, withheld, ...rounds }
}

const outcomeLine = (c: { passed: number; failed: number; blocked: number; notRun: number; notApplicable: number; total: number }) =>
  `${c.passed} passed, ${c.failed} failed, ${c.blocked} blocked, ${c.notRun} not run, ${c.notApplicable} not applicable, of ${c.total}`

function pageLine(label: string, facts: PlanFacts, settings: PlanSettings, since: string, withheld: string | null): void {
  const o = overview(facts, settings, since, withheld)
  const open = o.bugs.filter(r => r.bug.stateCategory !== "Completed" && r.bug.stateCategory !== "Removed").length
  console.log(`  ${label}: ${o.bugs.length} Bugs found, ${open} not Closed, ${o.holding.length} hold the go-live, ${o.underTest.length} under test,`
    + ` exit criteria ${o.gonogo.withheld ? "not read" : o.criteria.unmet ? "not met" : "met"}.`)
  for (const c of o.gonogo.criteria) console.log(`    ${c.met ? "met" : "not met"}: ${c.rule} ${c.actual}`)
}

async function checkPlan(org: string, project: string, planId: number, auth: string): Promise<void> {
  const base = `${org.replace(/\/+$/, "")}/${encodeURIComponent(project)}`
  const plan = (await must(`${base}/_apis/testplan/plans/${planId}?${API}`, auth)).body as PlanLike & { rootSuite?: { id?: number } }
  const rootSuiteId = plan.rootSuite?.id
  const [suites, points, runs, types, saved] = await Promise.all([
    allPages<SuiteLike>(`${base}/_apis/testplan/Plans/${planId}/suites?${API}`, auth).then(suitesOf),
    rootSuiteId
      ? allPages<PointLike>(`${base}/_apis/testplan/Plans/${planId}/Suites/${rootSuiteId}/TestPoint?includePointDetails=true&isRecursive=true&returnIdentityRef=true&${API}`, auth)
        .then(p => pointsOf(p, rootSuiteId))
      : Promise.resolve([]),
    allSkipped<{ id: number; name?: string }>(`${base}/_apis/test/runs?planId=${planId}&includeRunDetails=false&${API}`, RUN_PAGE, auth),
    bugTypes(base, auth),
    recordedSettings(base, planId, auth, planInfoOf(plan, TIME_ZONE).ownerId),
  ])
  const perRun = await mapLimit(runs, READS_AT_ONCE, async run =>
    resultsOf(await allSkipped<ResultLike>(`${base}/_apis/test/Runs/${run.id}/results?detailsToInclude=WorkItems&${API}`, RESULT_PAGE, auth), run.id, run.name ?? ""))
  // Each result with the work items its links name added, as the hub reads them.
  const results: Result[] = await withLinkedItems(perRun.flat(), links => linkedTo(base, links, auth))

  const caseIds = [...new Set(points.map(p => p.caseId))]
  const [cases, [planItem = null]] = await Promise.all([workItems(base, caseIds, auth), workItems(base, [planId], auth)])
  const caseLinks = caseLinksOf(cases)
  const linkedIds = linkedIdsOf(planItem)
  const linked = await workItems(base, linkedIds, auth)
  const under = childrenOf(linked)
  const candidateIds = bugIdsOf(caseLinks, results, under)
  const candidates = await workItems(base, candidateIds, auth)
  // What the page lists outside the Bug category and names as not read, as the hub works them out.
  const others = othersOf(candidates, types.types, results)
  const unread = unreadOf([...caseIds, ...linkedIds, ...candidateIds], [...cases, ...linked, ...candidates])
  const bugs = bugsOf(candidates, types.types, types.categories, caseLinks, results, under, TIME_ZONE)
  const underTest = underTestOf(candidates, types.types, types.categories, caseLinks, results, under, TIME_ZONE)
  // 1.0.0 followed Tests and Tested By, not Related, counted every Bug it found that way and did not
  // read the children of the work items linked to the plan.
  const none = new Map<number, number>()
  const testLinks = testLinksOf(cases)
  const oneIds = new Set(bugIdsOf(testLinks, results, none))
  const oneItems = candidates.filter(item => item?.id && oneIds.has(item.id))
  const bugsBefore: Bug[] = [...bugsOf(oneItems, types.types, types.categories, testLinks, results, none, TIME_ZONE), ...underTestOf(oneItems, types.types, types.categories, testLinks, results, none, TIME_ZONE)]

  const since = new Date(Date.now() - DAY_MS).toISOString()
  const facts = (found: Bug[], tested: Bug[]): PlanFacts => ({
    plan: planInfoOf(plan, TIME_ZONE), suites, points, results, bugs: found, underTest: tested, testLinks, bugStatesBefore: null, trend: null, tasks: [], signoffs: [],
    roundDates: saved.roundDates,
  })
  const now = overview(facts(bugs, underTest), saved.settings, since, saved.withheld)

  console.log(`Plan ${planId}: ${points.length} points, ${runs.length} runs, ${results.length} results.`)
  console.log(`  Exit criteria: ${saved.note}.`)
  console.log(`  Round dates: ${saved.roundsNote}.`)
  console.log(`  Outcomes: ${outcomeLine(now.counts)}; ${now.passPercent}% pass.`)

  console.log("  Bug candidates, the work items the plan's cases link, its results are associated with and the work items linked to the plan are parents of:")
  const found = new Set(bugs.map(b => b.id))
  const tested = new Set(underTest.map(b => b.id))
  const before = new Set(bugsBefore.map(b => b.id))
  for (const item of candidates) {
    if (!item?.id) continue
    const fields = item.fields ?? {}
    const type = String(fields["System.WorkItemType"] ?? "")
    const testedBy = testLinks.get(item.id)?.length ?? 0
    const related = (caseLinks.get(item.id)?.length ?? 0) - testedBy
    const fromResults = results.filter(r => r.bugIds.includes(item.id!)).length
    const resultLinks = (item.relations ?? []).filter(r => r.rel === "ArtifactLink" && TEST_RESULT.test(r.url ?? "")).length
    const now = found.has(item.id) ? "found" : tested.has(item.id) ? "under test" : "not a Bug"
    console.log(`    ${item.id} ${type || "(no type)"}, ${String(fields["System.State"] ?? "")}, severity ${String(fields["Microsoft.VSTS.Common.Severity"] ?? "none")}:`
      + ` cases link it ${testedBy} by Tests or Tested By and ${related} only by Related, ${fromResults} results of this plan, ${resultLinks} test result links,`
      + ` ${under.has(item.id) ? `a child of linked work item ${under.get(item.id)}` : "a child of no linked work item"};`
      + ` 1.0.0 ${before.has(item.id) ? "counts it" : "leaves it out"}, now ${now}.`)
  }

  console.log(`  Outside the Bug category, named by a result: ${others.map(o => `${o.id} ${o.type || "(no type)"} in cases ${o.caseIds.join(", ")}`).join("; ") || "none"}.`)
  console.log(`  Work items it could not read: ${unread.join(", ") || "none"}.`)
  console.log(`  Bugs under test that would hold the go-live and a failing case tests: ${now.linkedToFailing.map(b => b.id).join(", ") || "none"}.`)

  console.log("  The page:")
  pageLine("1.0.0", facts(bugsBefore, []), saved.settings, since, null)
  pageLine("Now", facts(bugs, underTest), saved.settings, since, saved.withheld)

  // A run that records outcomes again, such as a roll-up for a sign-off, repeats results. 1.0.0
  // counted them again in the Builds table, each case's runs and since yesterday. Now a run with a
  // result for every point the other runs ran, each with an outcome another run has for that point on
  // the same build or with no build, is set aside. A run whose name gives a round is weighed only
  // against the runs of that round, as the page weighs it. Each run's line shows that test against
  // the runs that are counted.
  const aside = now.rounds.aside
  const nameRound = (name: string | undefined) => roundOfName(name ?? "") ?? undefined
  const keyOf = (r: Result) => (r.pointId !== null ? `point ${r.pointId}` : `case ${r.caseId} ${r.configuration}`)
  console.log("  Runs: results, the points it ran of those the other counted runs ran, the results with an outcome")
  console.log("  another counted run has for the point on the same build or with no build, and whether it is set aside:")
  for (const [i, run] of runs.entries()) {
    const own = perRun[i]
    const round = nameRound(run.name)
    const others = results.filter(r => r.runId !== run.id && !aside.has(r.runId) && (round === undefined || nameRound(r.runName) === round))
    const otherKeys = new Set(others.map(keyOf))
    const ownKeys = new Set(own.map(keyOf))
    const covered = [...otherKeys].filter(key => ownKeys.has(key)).length
    const repeating = own.filter(r => others.some(o => keyOf(o) === keyOf(r) && o.outcome === r.outcome && (r.build === null || o.build?.id === r.build.id))).length
    const builds = [...new Set(own.map(r => r.build?.number ?? "no build"))]
    const times = own.map(r => r.completed).sort()
    console.log(`    Run ${run.id}${round === undefined ? "" : `, round ${round}`}: ${own.length} results, ${covered} of ${otherKeys.size} points, ${repeating} repeat;`
      + ` ${aside.has(run.id) ? "set aside as a roll-up" : "counted"}; builds ${builds.join(", ") || "none"};`
      + ` completed ${times[0] ?? "never"} to ${times[times.length - 1] ?? "never"}.`)
  }
  const counted = results.filter(r => !aside.has(r.runId))
  const ofRuns = (rs: readonly Result[]) => [...caseRuns(rs).values()].reduce((n, c) => n + c.of, 0)
  console.log(`  Results counted: 1.0.0 ${results.length}, now ${counted.length}, in ${runs.length - aside.size} of ${runs.length} runs.`)
  const rounds = now.rounds
  console.log(`  Rounds, by ${rounds.by}, current ${rounds.current ?? "none"}, ${rounds.outside} counted runs in no round, ${rounds.neverRun} cases never run:`)
  for (const row of rounds.rows) {
    console.log(`    Round ${row.round}: ${row.runs} runs, ${row.cases} cases, ${row.passed} passed, ${row.failed} failed, ${row.blocked} blocked, ${row.first} to ${row.last}.`)
  }
  const moved = new Map<string, number>()
  for (const c of rounds.cases) moved.set(c.movement, (moved.get(c.movement) ?? 0) + 1)
  console.log(`  Cases by movement: ${[...moved].map(([movement, n]) => `${movement} ${n}`).join(", ") || "none"}.`)
  console.log(`  Case runs counted: 1.0.0 ${ofRuns(results)}, now ${ofRuns(counted)}.`)
  console.log(`  Results since yesterday: 1.0.0 ${runsSince(results, since)}, now ${now.runsSince}, and ${now.rolledUpSince} left out.`)
  const everyResult = new Map<string, Result[]>()
  for (const r of results) pushTo(everyResult, r.build?.number ?? "", r)
  console.log("  Builds table, 1.0.0 to 1.3.0, which counted every result:")
  for (const [number, own] of everyResult) console.log(`    ${number ? `Build ${number}` : "No build"}: ${outcomeLine(countOutcomes(own))}.`)
  console.log("  Builds table, now, each point's latest result in each build:")
  for (const row of now.builds) console.log(`    ${row.build ? `Build ${row.build.number}` : "No build"}: ${outcomeLine(row.counts)}, and ${row.earlier} earlier left out.`)
}

async function main(): Promise<void> {
  const [org, project, ...plans] = process.argv.slice(2)
  const planIds = plans.map(Number).filter(n => Number.isInteger(n) && n > 0)
  if (!org || !project || !planIds.length) {
    console.error("Usage: npm run plan-check -- https://dev.azure.com/<organization> <project> <plan id> [<plan id> ...]")
    process.exitCode = 2
    return
  }
  const auth = authorization()
  if (!auth) {
    console.error("Set ADO_TOKEN to a bearer token, or ADO_PAT to a personal access token, with read access.")
    process.exitCode = 2
    return
  }
  for (const planId of planIds) {
    try {
      await checkPlan(org, project, planId, auth)
    } catch (error) {
      console.error(`Plan ${planId} could not be read: ${error instanceof Error ? error.message : String(error)}`)
      process.exitCode = 1
    }
  }
}

void main()
