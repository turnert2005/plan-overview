// How the page reads a large plan from Azure DevOps: every list page by page, a few reads at once, as
// slowly as Azure DevOps asks, and for as long as it keeps answering. Nothing here calls Azure DevOps
// itself. The hub gives each read, so a test can count the calls a large plan makes.

import { chunks, mapLimit } from "./adapt"
import type { Result } from "./model"
import { plural } from "./words"

// At most this many reads at once, so a plan with many runs does not flood Azure DevOps.
export const READS_AT_ONCE = 6
// A guard against a list that never ends: past this many pages, a read stops and says so.
export const MAX_PAGES = 200
export const RUN_PAGE = 100
// The most results a read gives when it asks for their work items.
export const RESULT_PAGE = 200

export type Paged<T> = T[] & { continuationToken?: string | null }

// Every item of a list read by continuation token. `cut` runs when the list has more pages than the
// guard allows, and the items read so far are kept.
export async function allPages<T>(read: (token: string | undefined) => Promise<Paged<T>>, cut: () => void): Promise<T[]> {
  const all: T[] = []
  let token: string | undefined
  for (let page = 0; page < MAX_PAGES; page++) {
    const batch = await read(token)
    all.push(...(batch ?? []))
    token = batch?.continuationToken || undefined
    if (!token) return all
  }
  cut()
  return all
}

// The Test Plans client's read of a project's plans, one page at a time.
export interface PlanLister<P> {
  getTestPlans(project: string, owner: string | undefined, continuationToken: string | undefined, includePlanDetails: boolean, filterActivePlans: boolean): Promise<Paged<P>>
}

// Every plan of the project, active or not, with each plan's details, since only the details hold
// when the plan last changed, which picks the plan to open when the URL names none.
export const planList = <P>(client: PlanLister<P>, project: string, cut: () => void): Promise<P[]> =>
  allPages(token => client.getTestPlans(project, undefined, token, true, false), cut)

// The most links to results one query may name, as Azure DevOps allows.
export const LINK_PAGE = 200

// The link Azure DevOps keeps from a work item to a test result.
export const resultLink = (r: { runId: number; id: number }) => `vstfs:///TestManagement/TcmResult/${r.runId}.${r.id}`

// Work item reads keyed by the links asked for, as the query for links to results answers.
export type LinkedItems = { artifactUrisQueryResult?: Record<string, readonly { id?: number }[] | null> | null } | null | undefined

// Each result with every work item linked to it added to the ids it names, whatever the item's type.
// The results read names only the work items of the Bug category, so the others are found by their
// links to the results, 200 links a query and a few queries at once. A query that fails fails the
// whole read, so the page keeps the ids the results name.
export async function withLinkedItems(results: readonly Result[], query: (links: string[]) => Promise<LinkedItems>): Promise<Result[]> {
  const found = new Map<string, number[]>()
  await mapLimit(chunks(results.map(resultLink), LINK_PAGE), READS_AT_ONCE, async links => {
    const answer = await query(links)
    for (const [link, items] of Object.entries(answer?.artifactUrisQueryResult ?? {})) {
      found.set(link.toLowerCase(), (items ?? []).flatMap(w => (typeof w?.id === "number" && w.id > 0 ? [w.id] : [])))
    }
  })
  return results.map(r => {
    const more = (found.get(resultLink(r).toLowerCase()) ?? []).filter(id => !r.bugIds.includes(id))
    return more.length ? { ...r, bugIds: [...r.bugIds, ...new Set(more)] } : r
  })
}

// Every item of a list read by skip and top: a page shorter than the size asked for is the last.
export async function allSkipped<T>(size: number, read: (skip: number, top: number) => Promise<T[]>, cut: () => void): Promise<T[]> {
  const all: T[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const batch = (await read(page * size, size)) ?? []
    all.push(...batch)
    if (batch.length < size) return all
  }
  cut()
  return all
}

export interface RunReads<Run, R> {
  runs: (skip: number, top: number) => Promise<Run[]>
  results: (run: Run, skip: number, top: number) => Promise<R[]>
}

// The results of every run of a plan: the runs page by page, then each run's results page by page, a
// few runs at once. After each run it tells how many runs it has read of how many.
export async function runResults<Run, R>(
  reads: RunReads<Run, R>,
  onRun: (done: number, total: number) => void,
  cut: (what: "runs" | "results") => void,
): Promise<{ run: Run; results: R[] }[]> {
  const runs = await allSkipped(RUN_PAGE, reads.runs, () => cut("runs"))
  let done = 0
  return mapLimit(runs, READS_AT_ONCE, async run => {
    const results = await allSkipped(RESULT_PAGE, (skip, top) => reads.results(run, skip, top), () => cut("results"))
    onRun(++done, runs.length)
    return { run, results }
  })
}

export const runProgressWords = (done: number, total: number) => `Read the results of ${done} of ${plural(total, "test run")}.`

// When Azure DevOps last answered a read.
let lastAnswer = Date.now()

export function answered(): void {
  lastAnswer = Date.now()
}

// A REST client each of whose calls counts as an answer when it settles.
export function tracked<T extends object>(client: T): T {
  return new Proxy(client, {
    get(target, key, receiver) {
      const value: unknown = Reflect.get(target, key, receiver)
      if (typeof value !== "function") return value
      return (...args: unknown[]) => {
        const answer: unknown = value.apply(target, args)
        if (answer && typeof (answer as PromiseLike<unknown>).then === "function") (answer as PromiseLike<unknown>).then(answered, answered)
        return answer
      }
    },
  })
}

// The answer of a long read, which goes on while Azure DevOps keeps answering, so a large plan reads to
// the end, and fails once Azure DevOps has not answered for `quietMs`, so the page never waits without end.
export function whileAnswering<T>(work: Promise<T>, quietMs: number): Promise<T> {
  answered()
  return new Promise<T>((resolve, reject) => {
    const timer = setInterval(() => {
      if (Date.now() - lastAnswer < quietMs) return
      clearInterval(timer)
      reject(new Error(`Azure DevOps has not answered for ${quietMs / 1000} seconds.`))
    }, Math.min(1_000, quietMs))
    work.then(v => { clearInterval(timer); resolve(v) }, e => { clearInterval(timer); reject(e) })
  })
}

// How many more times the page sends a request that Azure DevOps refused for now.
export const RETRIES = 5
// The longest the page waits after one answer, whatever the answer asks.
export const LONGEST_WAIT_MS = 300_000
// The first wait when a refusal does not say how long to wait. Each later one is twice as long.
const FIRST_WAIT_MS = 1_000

// The wait a Retry-After header asks for, in milliseconds: a number of seconds, or a date. Null when
// there is no header or it is neither.
export function retryAfterMs(value: string | null, now: number): number | null {
  const text = value?.trim() ?? ""
  if (text === "") return null
  if (/^-?\d+(\.\d+)?$/.test(text)) return Math.max(0, Math.round(Number(text) * 1_000))
  const at = Date.parse(text)
  return Number.isNaN(at) ? null : Math.max(0, at - now)
}

// Too many requests means Azure DevOps did not act on the request, so any request can go again. Service
// unavailable may come after a write was made, so only a read goes again.
const refusedForNow = (status: number, method: string) =>
  status === 429 || (status === 503 && (method === "GET" || method === "HEAD"))

// A fetch that waits as long as Azure DevOps asks before its next request, even after a good answer,
// and sends a refused request again up to RETRIES times. It tells `onWait` each wait it was asked for.
// Waiting counts as an answer, so a long wait does not trip the quiet guard. Once the retries run out,
// it gives the last answer, so the caller fails as it would have.
export function pacedFetch(base: typeof fetch, onWait: (ms: number) => void = () => {}): typeof fetch {
  let waitUntil = 0
  const ask = (ms: number) => {
    const wait = Math.min(ms, LONGEST_WAIT_MS)
    waitUntil = Math.max(waitUntil, Date.now() + wait)
    if (wait > 0) onWait(wait)
  }
  return async (input, init) => {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase()
    for (let retry = 0; ; retry++) {
      while (Date.now() < waitUntil) {
        await new Promise(resolve => setTimeout(resolve, Math.min(1_000, waitUntil - Date.now())))
        answered()
      }
      const response = await base(input instanceof Request ? input.clone() : input, init)
      answered()
      const asked = retryAfterMs(response.headers.get("Retry-After"), Date.now())
      if (retry < RETRIES && refusedForNow(response.status, method)) {
        ask(asked ?? FIRST_WAIT_MS * 2 ** retry)
        continue
      }
      if (asked !== null) ask(asked)
      return response
    }
  }
}

export const waitWords = (ms: number) =>
  `Azure DevOps asked the page to slow down, so it reads again in ${plural(Math.max(1, Math.ceil(ms / 1_000)), "second")}.`
