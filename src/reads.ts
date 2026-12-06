// How the page reads a large plan from Azure DevOps: every list page by page, a few reads at once, and
// for as long as Azure DevOps keeps answering. Nothing here calls Azure DevOps itself. The hub gives
// each read, so a test can count the calls a large plan makes.

import { mapLimit } from "./adapt"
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
