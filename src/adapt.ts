// Turns Azure DevOps responses into the shapes of src/model.ts. Pure: no SDK, no DOM. Each reader
// asks only for the fields it uses, so the REST clients' types fit it and a test can hand it plain
// objects, and each one leaves out what it cannot read rather than guess.

import { severityOf } from "./gonogo"
import { namedAsRollUp, outcomeNameOf, outcomeOf, type Bug, type LinkedItem, type OtherItem, type Person, type PlanChoice, type PlanInfo, type Point, type Result, type StateCategory, type Suite } from "./model"
import { reasonOfTags } from "./reasons"
import { dayIn } from "./words"

type When = Date | string | null | undefined

export interface WorkItemLike {
  id?: number
  fields?: Record<string, unknown>
  relations?: { rel?: string; url?: string; attributes?: unknown }[] | null
}

// Azure DevOps writes "0001-01-01" for a time it does not have, so any time before this is none.
const EARLIEST = Date.UTC(1900, 0, 1)

function timeOf(when: When): number | null {
  if (when === null || when === undefined || when === "") return null
  const t = when instanceof Date ? when.getTime() : Date.parse(when)
  return Number.isNaN(t) || t < EARLIEST ? null : t
}

const DAY_MS = 86_400_000

// The day a date from Azure DevOps falls on, as yyyy-mm-dd. Azure DevOps gives a date as a time, so
// the day depends on the zone, and the page names the zone beside it. A time at exactly midnight UTC
// is a date written with no time of day, as a bare date from a REST client or a day picked under a UTC
// profile is kept, so it is the day it names in every zone (decision 65).
export function dayOf(when: When, timeZone: string): string | null {
  const t = timeOf(when)
  if (t === null) return null
  return t % DAY_MS === 0 ? new Date(t).toISOString().slice(0, 10) : dayIn(t, timeZone)
}

// A time as toISOString writes it, so two times compare as strings.
export function isoOf(when: When): string | null {
  const t = timeOf(when)
  return t === null ? null : new Date(t).toISOString()
}

// A day as yyyy-mm-dd in the viewer's own time zone.
export function localDay(date: Date, timeZone: string): string {
  return dayIn(date.getTime(), timeZone)
}

// A positive whole id, which Azure DevOps gives as a number or, in a shallow reference, as text.
function idOf(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && /^\s*\d+\s*$/.test(value) ? Number(value) : NaN
  return Number.isSafeInteger(n) && n > 0 ? n : null
}

const textField = (value: unknown): string => (typeof value === "string" ? value : "")

// A person from an identity, or from a name written with an address, which is left out.
export function personOf(value: unknown): Person | null {
  const raw = typeof value === "string" ? value.replace(/\s*<[^>]*>\s*$/, "") : value && typeof value === "object" ? (value as { displayName?: unknown }).displayName : undefined
  const name = typeof raw === "string" ? raw.trim() : ""
  return name ? { name } : null
}

export interface PlanLike {
  id: number
  name: string
  description?: string
  startDate?: When
  endDate?: When
  iteration?: string
  owner?: unknown
  state?: string
}

// The plan's description to show: the one on the plan's work item, which keeps the angle brackets
// someone typed escaped, where the Test Plans read gives them back as tags. Without it, the Test Plans one.
export function descriptionOf(plan: PlanLike, planItem: WorkItemLike | null): string {
  const field = planItem?.fields?.["System.Description"]
  if (typeof field === "string") return field
  return typeof plan.description === "string" ? plan.description : ""
}

// A plan is active unless its state says otherwise.
const isActive = (p: { state?: string }) => !p.state || /^active$/i.test(p.state)

// The id of the account an identity names, trimmed, or "" when it names none.
function accountIdOf(value: unknown): string {
  const id = value && typeof value === "object" ? (value as { id?: unknown }).id : undefined
  return typeof id === "string" ? id.trim() : ""
}

export function planInfoOf(plan: PlanLike, timeZone: string): PlanInfo {
  const ownerId = accountIdOf(plan.owner)
  return {
    id: plan.id,
    name: plan.name ?? "",
    description: typeof plan.description === "string" ? plan.description : "",
    startDate: dayOf(plan.startDate, timeZone),
    endDate: dayOf(plan.endDate, timeZone),
    iteration: plan.iteration ?? "",
    owner: personOf(plan.owner),
    ...(ownerId ? { ownerId } : {}),
    active: isActive(plan),
  }
}

export interface PlanListItem {
  id: number
  name: string
  state?: string
  updatedDate?: When
}

const byName = (a: { id: number; name: string }, b: { id: number; name: string }) =>
  a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }) || a.id - b.id

// The picker's plans, the active ones first, each in name order, and the plan to open when the URL
// names none: the active plan changed last, or the newest plan when none is active.
export function planChoices(list: readonly PlanListItem[]): { plans: PlanChoice[]; defaultId: number | null } {
  const plans = list
    .map(p => ({ id: p.id, name: p.name ?? "", active: isActive(p) }))
    .sort((a, b) => Number(b.active) - Number(a.active) || byName(a, b))
  const active = list.filter(isActive)
  const pool = active.length ? active : list
  const rank = (p: PlanListItem) => timeOf(p.updatedDate) ?? -Infinity
  const best = pool.reduce<PlanListItem | null>((top, p) => (!top || rank(p) > rank(top) || (rank(p) === rank(top) && p.id > top.id) ? p : top), null)
  return { plans, defaultId: best ? best.id : null }
}

// The plan the URL's query names as planId, or null.
export function planIdOf(query: unknown): number | null {
  const value = query && typeof query === "object" ? (query as Record<string, unknown>).planId : undefined
  return typeof value === "string" ? idOf(value) : null
}

// What to say when the URL's planId is there but names no plan, such as abc, -5 or 22.5. The page
// shows the words as text, and a long value is cut so the note stays one line.
export function planLinkProblemOf(query: unknown): string {
  const value = query && typeof query === "object" ? (query as Record<string, unknown>).planId : undefined
  if (typeof value !== "string" || !value.trim() || idOf(value) !== null) return ""
  const shown = value.length > 24 ? `${value.slice(0, 24)}...` : value
  return `The link names plan "${shown}", which is not a plan id, so the plan changed last opens instead.`
}

// The view a viewer chose, saved per user: the tab view, or else the one-page view.
export function readLayout(raw: unknown): "page" | "tabs" {
  return raw === "tabs" ? "tabs" : "page"
}

export interface SuiteLike {
  id: number
  name: string
  parentSuite?: { id?: number | string } | null
  requirementId?: number
}

export function suitesOf(suites: readonly SuiteLike[]): Suite[] {
  return suites.map(s => ({ id: s.id, name: s.name ?? "", parentId: idOf(s.parentSuite?.id), requirementId: idOf(s.requirementId) }))
}

export interface PointLike {
  id: number
  testSuite?: { id?: number | string } | null
  testCaseReference?: { id?: number | string; name?: string } | null
  configuration?: { name?: string } | null
  tester?: unknown
  results?: { outcome?: string | number } | null
}

// Each point with a case. A point that does not name its suite is put in the suite it was read from.
export function pointsOf(points: readonly PointLike[], suiteId: number): Point[] {
  return points.flatMap(p => {
    const caseId = idOf(p.testCaseReference?.id)
    if (caseId === null) return []
    return [{
      id: p.id,
      suiteId: idOf(p.testSuite?.id) ?? suiteId,
      caseId,
      caseTitle: p.testCaseReference?.name || `Test case ${caseId}`,
      configuration: p.configuration?.name ?? "",
      tester: personOf(p.tester),
      outcome: outcomeOf(p.results?.outcome),
      ...named(p.results?.outcome),
    }]
  })
}

export interface ResultLike {
  id: number
  testRun?: { id?: string; name?: string } | null
  testPoint?: { id?: string } | null
  testCase?: { id?: string } | null
  outcome?: string
  completedDate?: When
  startedDate?: When
  configuration?: { name?: string } | null
  build?: { id?: string; name?: string } | null
  comment?: string
  associatedBugs?: { id?: string }[] | null
  runBy?: unknown
  lastUpdatedBy?: unknown
}

const unique = (ids: readonly number[]) => [...new Set(ids)]

// The outcome's own name, as a field only when there is one, such as Inconclusive.
function named(outcome: string | number | undefined): { outcomeName?: string } {
  const name = outcomeNameOf(outcome)
  return name ? { outcomeName: name } : {}
}

// A person as a field only when Azure DevOps named one.
function personField<K extends string>(key: K, value: unknown): { [key in K]?: Person } {
  const person = personOf(value)
  return (person ? { [key]: person } : {}) as { [key in K]?: Person }
}

// Each result of a run with a case and a time. A result not yet completed counts from its start. Each
// result carries the name of its run, the run's own or, when the run came without one, the name the
// result gives its run, and a result of a run named as a roll-up says so. It names the tester who ran
// it and the account that last changed it, when Azure DevOps names them.
export function resultsOf(results: readonly ResultLike[], runId: number, runName = ""): Result[] {
  return results.flatMap(r => {
    const name = runName || r.testRun?.name || ""
    const caseId = idOf(r.testCase?.id)
    const completed = isoOf(r.completedDate) ?? isoOf(r.startedDate)
    if (caseId === null || completed === null) return []
    const buildId = idOf(r.build?.id)
    return [{
      id: r.id,
      runId: idOf(r.testRun?.id) ?? runId,
      pointId: idOf(r.testPoint?.id),
      caseId,
      outcome: outcomeOf(r.outcome),
      ...named(r.outcome),
      completed,
      configuration: r.configuration?.name ?? "",
      build: buildId === null ? null : { id: buildId, number: r.build?.name?.trim() || String(buildId) },
      comment: r.comment ?? "",
      bugIds: unique((r.associatedBugs ?? []).map(b => idOf(b.id)).filter((id): id is number => id !== null)),
      ...(namedAsRollUp(name) ? { namedRollUp: true as const } : {}),
      ...(name ? { runName: name } : {}),
      ...personField("runBy", r.runBy),
      ...personField("lastUpdatedBy", r.lastUpdatedBy),
    }]
  })
}

const TEST_LINKS = new Set(["Microsoft.VSTS.Common.TestedBy-Forward", "Microsoft.VSTS.Common.TestedBy-Reverse"])
const CASE_LINKS = new Set([...TEST_LINKS, "System.LinkTypes.Related"])

function workItemIdOf(url: string | undefined): number | null {
  const match = /\/workitems\/(\d+)$/i.exec(url ?? "")
  return match ? idOf(match[1]) : null
}

// Each work item the cases link by one of the link types, with the cases that link it.
function linksOf(cases: readonly (WorkItemLike | null)[], types: ReadonlySet<string>): Map<number, number[]> {
  const links = new Map<number, number[]>()
  for (const item of cases) {
    if (!item?.id) continue
    for (const relation of item.relations ?? []) {
      const target = types.has(relation.rel ?? "") ? workItemIdOf(relation.url) : null
      if (target === null) continue
      const owners = links.get(target) ?? []
      if (!owners.includes(item.id)) owners.push(item.id)
      links.set(target, owners)
    }
  }
  return links
}

// Each work item the plan's cases link by Tests, Tested By or Related, with the cases that link it.
export const caseLinksOf = (cases: readonly (WorkItemLike | null)[]) => linksOf(cases, CASE_LINKS)

// Each work item the plan's cases link by Tests or Tested By, with the cases that link it. A case that
// only relates to a work item does not say it tests it.
export const testLinksOf = (cases: readonly (WorkItemLike | null)[]) => linksOf(cases, TEST_LINKS)

// The reason the tags of each case give for its points not run, by case id, for each case with one.
export function notRunReasonsOf(cases: readonly (WorkItemLike | null)[]): Map<number, string> {
  const reasons = new Map<number, string>()
  for (const item of cases) {
    const reason = item?.id ? reasonOfTags(item.fields?.["System.Tags"]) : null
    if (item?.id && reason !== null) reasons.set(item.id, reason)
  }
  return reasons
}

// The work items that may be the plan's Bugs: those its cases link, those its results are associated
// with and the children of the work items linked to the plan, once each and in id order. bugsOf and
// underTestOf sort them.
export function bugIdsOf(caseLinks: ReadonlyMap<number, number[]>, results: readonly Result[], under: ReadonlyMap<number, number>): number[] {
  return unique([...caseLinks.keys(), ...results.flatMap(r => r.bugIds), ...under.keys()]).sort((a, b) => a - b)
}

const CHILD = "System.LinkTypes.Hierarchy-Forward"

// Each child of the work items linked to the plan, with the work item it is a child of. Read them with
// their links.
export function childrenOf(linked: readonly (WorkItemLike | null)[]): Map<number, number> {
  const children = new Map<number, number>()
  for (const item of linked) {
    if (!item?.id) continue
    for (const relation of item.relations ?? []) {
      const child = relation.rel === CHILD ? workItemIdOf(relation.url) : null
      if (child !== null && !children.has(child)) children.set(child, item.id)
    }
  }
  return children
}

// The category of each state, by work item type and then by state name, as the project defines them.
export type StateCategories = ReadonlyMap<string, ReadonlyMap<string, string>>

const CATEGORIES: readonly StateCategory[] = ["Proposed", "InProgress", "Resolved", "Completed", "Removed"]

// A state's category in its type. When the type's states could not be read, the category is guessed
// from the names the processes Microsoft ships use.
export function stateCategoryOf(type: string, state: string, categories: StateCategories): StateCategory {
  const known = categories.get(type)?.get(state)
  if (known && (CATEGORIES as readonly string[]).includes(known)) return known as StateCategory
  const name = state.trim().toLowerCase()
  if (name === "closed" || name === "done" || name === "completed") return "Completed"
  if (name === "removed") return "Removed"
  if (name === "resolved") return "Resolved"
  if (name === "new" || name === "proposed" || name === "to do") return "Proposed"
  return "InProgress"
}

// The state a Bug waits in for a retest when the plan's criteria name none: the first state in the
// Resolved category of the project's Bug types, in their order, or "" when they have none. When the
// page could not read every type's states, it is Resolved, as in the processes Microsoft ships.
export function readyStateOf(types: Iterable<string>, categories: StateCategories): string {
  const read = [...types].map(type => categories.get(type))
  for (const states of read) for (const [state, category] of states ?? []) if (category === "Resolved") return state
  return read.length && read.every(Boolean) ? "" : "Resolved"
}

// Every state of the project's Bug types once, in the types' order, or null when the page could not
// read every type's states, so it cannot tell a state the project lacks.
export function bugStatesOf(types: Iterable<string>, categories: StateCategories): string[] | null {
  const read = [...types].map(type => categories.get(type))
  if (!read.length || !read.every(Boolean)) return null
  const states: string[] = []
  for (const type of read) for (const state of type!.keys()) if (!states.includes(state)) states.push(state)
  return states
}

// The category of each state of the Bug types of each project other than the plan's that a Bug comes
// from, by the project's name. A project with no categories could not be read, so its states are
// guessed from their names.
export type OtherCategories = ReadonlyMap<string, StateCategories>

// The Bug types to read in each project other than the plan's that the work items given come from, by
// the project's name, so each Bug's state takes the category its own project gives it.
export function otherProjectTypesOf(items: readonly (WorkItemLike | null)[], bugTypes: ReadonlySet<string>, home: string): Map<string, Set<string>> {
  const wanted = new Map<string, Set<string>>()
  for (const item of items) {
    const fields = item?.fields ?? {}
    const project = textField(fields["System.TeamProject"])
    const type = textField(fields["System.WorkItemType"])
    if (!project || project.toLowerCase() === home.toLowerCase() || !bugTypes.has(type)) continue
    wanted.set(project, (wanted.get(project) ?? new Set()).add(type))
  }
  return wanted
}

type BugReader = (
  items: readonly (WorkItemLike | null)[],
  bugTypes: ReadonlySet<string>,
  categories: StateCategories,
  caseLinks: ReadonlyMap<number, number[]>,
  results: readonly Result[],
  under: ReadonlyMap<number, number>,
  timeZone: string,
  elsewhere?: OtherCategories,
) => Bug[]

// A Bug's priority, 1 first, as a whole number 0 or more, or null when the field is empty, missing or
// not such a number. Azure DevOps gives it as a number, and a string of digits counts too.
export function priorityOf(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && /^\s*\d+\s*$/.test(value) ? Number(value) : Number.NaN
  return Number.isInteger(n) && n >= 0 ? n : null
}

// The Bugs among the work items, each with the cases of the plan linked to it: those that link it and
// those whose results are associated with it. found says whether to keep the Bugs the plan found, those
// a result of this plan is associated with or a work item linked to the plan is the parent of, or the
// others.
function bugsWhere(found: boolean): BugReader {
  return (items, bugTypes, categories, caseLinks, results, under, timeZone, elsewhere = new Map()) => items.flatMap(item => {
    const fields = item?.fields ?? {}
    const type = textField(fields["System.WorkItemType"])
    if (!item?.id || !bugTypes.has(type)) return []
    const id = item.id
    const fromResults = results.filter(r => r.bugIds.includes(id)).map(r => r.caseId)
    const parent = under.get(id) ?? null
    if ((fromResults.length > 0 || parent !== null) !== found) return []
    const state = textField(fields["System.State"])
    return [{
      id,
      type,
      title: textField(fields["System.Title"]),
      state,
      stateCategory: stateCategoryOf(type, state, elsewhere.get(textField(fields["System.TeamProject"])) ?? categories),
      severity: severityOf(fields["Microsoft.VSTS.Common.Severity"]),
      priority: priorityOf(fields["Microsoft.VSTS.Common.Priority"]),
      assignedTo: personOf(fields["System.AssignedTo"]),
      targetDate: dayOf((fields["Microsoft.VSTS.Scheduling.TargetDate"] ?? fields["Microsoft.VSTS.Scheduling.DueDate"]) as When, timeZone),
      caseIds: unique([...(caseLinks.get(id) ?? []), ...fromResults]).sort((a, b) => a - b),
      under: parent,
      acceptanceCriteria: textField(fields["Microsoft.VSTS.Common.AcceptanceCriteria"]),
    }]
  })
}

// The Bugs this plan found: those a result of this plan is associated with, and those whose parent is
// a work item linked to the plan. They hold the go-live.
export const bugsOf: BugReader = bugsWhere(true)

// The Bugs the plan's cases test or relate to that no result of this plan is associated with and no
// work item linked to the plan is the parent of, such as a fix delivered as a Bug, a defect found in
// production or one an earlier plan found. The plan tests them rather than found them, so they do not
// hold the go-live.
export const underTestOf: BugReader = bugsWhere(false)

// The work items a result of this plan names whose type is not one of the project's Bug types, each
// with the cases whose results name it, in id order. A story a case tests or a task under a work item
// linked to the plan is left out, since no result names it.
export function othersOf(items: readonly (WorkItemLike | null)[], bugTypes: ReadonlySet<string>, results: readonly Result[]): OtherItem[] {
  return items
    .flatMap(item => {
      const fields = item?.fields ?? {}
      const type = textField(fields["System.WorkItemType"])
      if (!item?.id || bugTypes.has(type)) return []
      const id = item.id
      const caseIds = unique(results.filter(r => r.bugIds.includes(id)).map(r => r.caseId)).sort((a, b) => a - b)
      if (!caseIds.length) return []
      return [{ id, type, title: textField(fields["System.Title"]), state: textField(fields["System.State"]), assignedTo: personOf(fields["System.AssignedTo"]), caseIds }]
    })
    .sort((a, b) => a.id - b.id)
}

// The ids asked for that a read did not return, once each and in id order. A read that omits what it
// cannot return leaves out a work item that was deleted or that the viewer may not read.
export function unreadOf(asked: readonly number[], items: readonly (WorkItemLike | null)[]): number[] {
  const read = new Set(items.flatMap(item => (item?.id ? [item.id] : [])))
  return unique(asked.filter(id => !read.has(id))).sort((a, b) => a - b)
}

// Each work item's state as it was at an earlier time. One that did not exist then is left out.
export function statesBeforeOf(items: readonly (WorkItemLike | null)[]): Map<number, string> {
  const states = new Map<number, string>()
  for (const item of items) {
    const state = textField(item?.fields?.["System.State"])
    if (item?.id && state) states.set(item.id, state)
  }
  return states
}

// The work items a work item links, once each, leaving out files, web links and itself.
export function linkedIdsOf(item: WorkItemLike | null): number[] {
  if (!item) return []
  const ids = (item.relations ?? []).map(r => workItemIdOf(r.url)).filter((id): id is number => id !== null && id !== item.id)
  return unique(ids)
}

// The work items linked to the plan, in id order.
export function tasksOf(items: readonly (WorkItemLike | null)[]): LinkedItem[] {
  return items
    .flatMap(item => {
      const fields = item?.fields ?? {}
      return item?.id
        ? [{ id: item.id, type: textField(fields["System.WorkItemType"]), title: textField(fields["System.Title"]), state: textField(fields["System.State"]), assignedTo: personOf(fields["System.AssignedTo"]) }]
        : []
    })
    .sort((a, b) => a.id - b.id)
}

// The Analytics host of a collection: its own host in the cloud, or the collection itself on a server.
export function analyticsBase(collectionUrl: string): string {
  const url = collectionUrl.endsWith("/") ? collectionUrl : `${collectionUrl}/`
  const cloud = /^https:\/\/dev\.azure\.com\/([^/]+)\/$/i.exec(url)
  if (cloud) return `https://analytics.dev.azure.com/${cloud[1]}/`
  const older = /^https:\/\/([^./]+)\.visualstudio\.com\/$/i.exec(url)
  if (older) return `https://${older[1]}.analytics.visualstudio.com/`
  return url
}

// The address of a query on the test point snapshots of one project, at one version of the feed.
export function trendUrl(base: string, project: string, version: string, apply: string): string {
  return `${base}${encodeURIComponent(project)}/_odata/${version}/TestPointHistorySnapshot?$apply=${encodeURIComponent(apply)}`
}

// Whether a computed background color is dark. A clear background says nothing, so it is not dark.
export function isDarkBackground(color: string): boolean {
  const match = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(color.trim())
  if (!match) return false
  const alpha = match[4] === undefined ? 1 : match[4].endsWith("%") ? parseFloat(match[4]) / 100 : parseFloat(match[4])
  if (alpha === 0) return false
  const [r, g, b] = [match[1], match[2], match[3]].map(Number)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128
}

export function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

// The answers of a read for each item, in the items' order, with at most `limit` reads at once.
export async function mapLimit<T, R>(items: readonly T[], limit: number, read: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const answers = new Array<R>(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      answers[i] = await read(items[i], i)
    }
  }
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), items.length) }, worker))
  return answers
}
