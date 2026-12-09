// How the page reads a large plan: every list page by page, never more than a few reads at once, the
// number of calls a large plan makes, and a read that goes on while Azure DevOps answers. Every read
// here is invented.

import { afterEach, describe, expect, it, vi } from "vitest"

import { othersOf, planChoices, resultsOf, type PlanListItem } from "../src/adapt"
import {
  allPages, allSkipped, LINK_PAGE, LONGEST_WAIT_MS, MAX_PAGES, pacedFetch, planList, READS_AT_ONCE, RESULT_PAGE, resultLink, retryAfterMs, RETRIES, RUN_PAGE,
  runProgressWords, runResults, tracked, waitWords, whileAnswering, withLinkedItems, type LinkedItems, type Paged,
} from "../src/reads"

const page = <T>(items: T[], token?: string): Paged<T> => Object.assign(items, { continuationToken: token })

describe("the plan list", () => {
  // As Azure DevOps answers: a plan's last change comes only with the plan's details.
  const lister = (plans: Required<PlanListItem>[]) => ({
    getTestPlans: vi.fn(async (_project: string, _owner: string | undefined, token: string | undefined, details: boolean, _active: boolean) =>
      page(plans.slice(token ? 2 : 0, token ? undefined : 2).map(p => (details ? p : { id: p.id, name: p.name, state: p.state })), token ? undefined : "next")),
  })

  it("reads every page of plans, active or not, in the project asked", async () => {
    const client = lister([
      { id: 3, name: "C", state: "Active", updatedDate: new Date("2026-12-01T00:00:00Z") },
      { id: 4, name: "D", state: "Inactive", updatedDate: new Date("2026-12-02T00:00:00Z") },
      { id: 5, name: "E", state: "Active", updatedDate: new Date("2026-12-03T00:00:00Z") },
    ])
    const plans = await planList(client, "Fabrikam", vi.fn())
    expect(plans.map(p => p.id)).toEqual([3, 4, 5])
    expect(client.getTestPlans.mock.calls.map(c => [c[0], c[1], c[2], c[4]])).toEqual([["Fabrikam", undefined, undefined, false], ["Fabrikam", undefined, "next", false]])
    expect(client.getTestPlans.mock.calls.every(c => c[3] === true)).toBe(true)
  })

  it("opens the active plan changed last, not the newest one, when the URL names no plan", async () => {
    const client = lister([
      { id: 7, name: "Release 1", state: "Active", updatedDate: new Date("2026-12-08T15:00:00Z") },
      { id: 8, name: "Release 2", state: "Active", updatedDate: new Date("2026-11-20T15:00:00Z") },
      { id: 9, name: "Release 3", state: "Inactive", updatedDate: new Date("2026-12-09T15:00:00Z") },
    ])
    expect(planChoices(await planList(client, "Fabrikam", vi.fn())).defaultId).toBe(7)
  })
})

describe("the work items linked to the results", () => {
  // Three failed results of one run, as the results read gives them: it names a Bug's id and leaves out
  // a work item of a type outside the Bug category, such as a custom defect type.
  const failed = (id: number, caseId: number, bugs: number[]) => ({
    id, testCase: { id: String(caseId) }, outcome: "Failed", completedDate: "2026-12-07T10:00:00Z", associatedBugs: bugs.map(b => ({ id: String(b) })),
  })
  const results = resultsOf([failed(100000, 70, [74]), failed(100001, 70, [75]), failed(100002, 71, [])], 14)
  const linked: Record<string, number[]> = {
    "vstfs:///TestManagement/TcmResult/14.100000": [74],
    "vstfs:///TestManagement/TcmResult/14.100001": [75],
    "vstfs:///TestManagement/TcmResult/14.100002": [76],
  }
  const query = vi.fn(async (links: string[]): Promise<LinkedItems> => ({ artifactUrisQueryResult: Object.fromEntries(links.map(l => [l, (linked[l] ?? []).map(id => ({ id }))])) }))
  const item = (id: number, type: string) => ({ id, fields: { "System.WorkItemType": type, "System.Title": `${type} ${id}`, "System.State": "Active" } })

  it("lists a work item outside the Bug category that a failed result names", async () => {
    const read = await withLinkedItems(results, query)
    expect(read.map(r => r.bugIds)).toEqual([[74], [75], [76]])
    const others = othersOf([item(74, "Bug"), item(75, "Bug"), item(76, "Defect")], new Set(["Bug"]), read)
    expect(others.map(o => [o.id, o.type, o.caseIds])).toEqual([[76, "Defect", [71]]])
  })

  it("asks for each result by its link, at most 200 links a query", async () => {
    query.mockClear()
    const many = resultsOf(Array.from({ length: 450 }, (_, i) => failed(100000 + i, 70, [])), 9)
    const read = await withLinkedItems(many, query)
    expect(read).toHaveLength(450)
    expect(LINK_PAGE).toBe(200)
    expect(query.mock.calls.map(c => c[0].length)).toEqual([200, 200, 50])
    expect(query.mock.calls[0][0][0]).toBe("vstfs:///TestManagement/TcmResult/9.100000")
    expect(resultLink({ runId: 9, id: 100449 })).toBe(query.mock.calls[2][0][49])
  })

  it("asks nothing for a plan with no results, and keeps a result whose links name nothing new", async () => {
    query.mockClear()
    expect(await withLinkedItems([], query)).toEqual([])
    expect(query).not.toHaveBeenCalled()
    const read = await withLinkedItems(results.slice(0, 1), async () => ({ artifactUrisQueryResult: { [resultLink(results[0]).toUpperCase()]: [{ id: 74 }] } }))
    expect(read[0]).toBe(results[0])
  })

  it("fails whole when a query fails, so the page can fall back to the Bugs the results name", async () => {
    await expect(withLinkedItems(results, async () => { throw new Error("TF401353") })).rejects.toThrow("TF401353")
  })
})

describe("a list read page by page", () => {
  it("follows the continuation token to the last page", async () => {
    const asked: (string | undefined)[] = []
    const cut = vi.fn()
    const all = await allPages(async token => {
      asked.push(token)
      return token === undefined ? page([1, 2], "b") : token === "b" ? page([3], "c") : page([4])
    }, cut)
    expect(all).toEqual([1, 2, 3, 4])
    expect(asked).toEqual([undefined, "b", "c"])
    expect(cut).not.toHaveBeenCalled()
  })

  it("stops at the guard and says the list was cut", async () => {
    const cut = vi.fn()
    let calls = 0
    const all = await allPages(async () => page([calls++], "more"), cut)
    expect(calls).toBe(MAX_PAGES)
    expect(all).toHaveLength(MAX_PAGES)
    expect(cut).toHaveBeenCalledOnce()
  })

  it("reads by skip and top until a page comes back short", async () => {
    const asked: [number, number][] = []
    const cut = vi.fn()
    const all = await allSkipped(100, async (skip, top) => {
      asked.push([skip, top])
      return Array.from({ length: Math.max(0, Math.min(top, 250 - skip)) }, (_, i) => skip + i)
    }, cut)
    expect(all).toHaveLength(250)
    expect(asked).toEqual([[0, 100], [100, 100], [200, 100]])
    expect(cut).not.toHaveBeenCalled()
  })

  it("asks once more after a full last page, and stops at the guard", async () => {
    let calls = 0
    expect(await allSkipped(2, async skip => { calls++; return skip < 4 ? [skip, skip + 1] : [] }, vi.fn())).toEqual([0, 1, 2, 3])
    expect(calls).toBe(3)
    const cut = vi.fn()
    calls = 0
    await allSkipped(1, async skip => { calls++; return [skip] }, cut)
    expect(calls).toBe(MAX_PAGES)
    expect(cut).toHaveBeenCalledOnce()
  })
})

// A plan with `runs` runs of `perRun` results each, which counts the calls made and the reads at once.
function fakePlan(runs: number, perRun: number) {
  const count = { runs: 0, results: 0, open: 0, most: 0 }
  const reads = {
    runs: async (skip: number, top: number) => {
      count.runs++
      return Array.from({ length: Math.max(0, Math.min(top, runs - skip)) }, (_, i) => ({ id: skip + i + 1 }))
    },
    results: async (run: { id: number }, skip: number, top: number) => {
      count.results++
      count.open++
      count.most = Math.max(count.most, count.open)
      await Promise.resolve()
      count.open--
      return Array.from({ length: Math.max(0, Math.min(top, perRun - skip)) }, (_, i) => ({ runId: run.id, n: skip + i }))
    },
  }
  return { count, reads }
}

describe("the results of a plan with many runs", () => {
  it("makes one call per page of runs and one per page of each run's results, a few at once", async () => {
    const { count, reads } = fakePlan(250, 1_200)
    const progress: [number, number][] = []
    const cut = vi.fn()
    const read = await runResults(reads, (done, total) => progress.push([done, total]), cut)
    expect(read).toHaveLength(250)
    expect(read.reduce((n, r) => n + r.results.length, 0)).toBe(300_000)
    expect(read[0].results[0]).toEqual({ runId: 1, n: 0 })
    expect(read[249].run).toEqual({ id: 250 })
    expect(count.runs).toBe(Math.ceil(250 / RUN_PAGE))
    // 1,200 results fill 6 pages of 200, and a 7th call finds the run has no more.
    expect(count.results).toBe(250 * (1_200 / RESULT_PAGE + 1))
    expect(count.most).toBeLessThanOrEqual(READS_AT_ONCE)
    expect(count.most).toBe(READS_AT_ONCE)
    expect(progress).toHaveLength(250)
    expect(progress[progress.length - 1]).toEqual([250, 250])
    expect(cut).not.toHaveBeenCalled()
  })

  it("makes 1 call for the runs and 7 for each run of the large plan the draw test uses", async () => {
    const { count, reads } = fakePlan(61, 1_200)
    await runResults(reads, () => undefined, vi.fn())
    expect(count.runs + count.results).toBe(1 + 61 * 7)
  })

  it("reads a plan with no runs in one call", async () => {
    const { count, reads } = fakePlan(0, 0)
    const progress = vi.fn()
    expect(await runResults(reads, progress, vi.fn())).toEqual([])
    expect(count.runs).toBe(1)
    expect(count.results).toBe(0)
    expect(progress).not.toHaveBeenCalled()
  })

  it("says how far it has come", () => {
    expect(runProgressWords(40, 250)).toBe("Read the results of 40 of 250 test runs.")
    expect(runProgressWords(1, 1)).toBe("Read the results of 1 of 1 test run.")
  })
})

describe("a read that goes on while Azure DevOps answers", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("reads a large plan to the end however long it takes, while answers keep coming", async () => {
    vi.useFakeTimers()
    const client = tracked({ read: () => new Promise<number>(resolve => setTimeout(() => resolve(1), 30_000)) })
    const work = (async () => {
      let n = 0
      for (let i = 0; i < 10; i++) n += await client.read()
      return n
    })()
    const read = whileAnswering(work, 60_000)
    await vi.advanceTimersByTimeAsync(300_000)
    await expect(read).resolves.toBe(10)
  })

  it("stops once Azure DevOps has not answered for the quiet time", async () => {
    vi.useFakeTimers()
    const client = tracked({ read: () => new Promise<number>(() => undefined) })
    const read = whileAnswering(client.read(), 60_000)
    const failed = read.then(() => null, (error: Error) => error.message)
    await vi.advanceTimersByTimeAsync(59_000)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(await failed).toBe("Azure DevOps has not answered for 60 seconds.")
  })

  it("counts a failed call as an answer, and passes its error on", async () => {
    vi.useFakeTimers()
    const client = tracked({ read: () => Promise.reject(new Error("Internal error")), name: "fake" })
    expect(client.name).toBe("fake")
    await expect(whileAnswering(client.read(), 60_000)).rejects.toThrow("Internal error")
  })
})

// An answer of Azure DevOps with a status and, when given, the Retry-After header.
const answer = (status: number, retryAfter?: string): Response =>
  new Response(status === 200 ? "{}" : null, { status, headers: retryAfter === undefined ? {} : { "Retry-After": retryAfter } })

// A fetch that gives these answers in turn, the last again once they run out, and counts its calls.
function answers(...list: Response[]) {
  const calls: (string | undefined)[] = []
  const base = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    calls.push(init?.method)
    return list[Math.min(calls.length - 1, list.length - 1)].clone()
  })
  return { base: base as unknown as typeof fetch, calls }
}

describe("a read that Azure DevOps asks to slow down", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("reads Retry-After as seconds or as a date, and nothing else", () => {
    const now = Date.UTC(2026, 11, 8, 12)
    expect(retryAfterMs("5", now)).toBe(5_000)
    expect(retryAfterMs(" 0.5 ", now)).toBe(500)
    expect(retryAfterMs("Tue, 08 Dec 2026 12:00:30 GMT", now)).toBe(30_000)
    expect(retryAfterMs("Tue, 08 Dec 2026 11:59:00 GMT", now)).toBe(0)
    expect(retryAfterMs("-3", now)).toBe(0)
    for (const value of [null, "", "soon"]) expect(retryAfterMs(value, now)).toBeNull()
  })

  it("waits as long as an answer asks before its next read, even when the answer is good", async () => {
    vi.useFakeTimers()
    const { base, calls } = answers(answer(200, "10"), answer(200))
    const paced = pacedFetch(base)
    expect((await paced("https://example.test/a")).status).toBe(200)
    const next = paced("https://example.test/b")
    await vi.advanceTimersByTimeAsync(9_999)
    expect(calls.length).toBe(1)
    await vi.advanceTimersByTimeAsync(1)
    expect((await next).status).toBe(200)
    expect(calls.length).toBe(2)
  })

  it("reads a refused read again after the wait it asks for, and gives the good answer", async () => {
    vi.useFakeTimers()
    const waits: number[] = []
    const { base, calls } = answers(answer(429, "3"), answer(503, "2"), answer(200))
    const read = pacedFetch(base, ms => waits.push(ms))("https://example.test/a")
    await vi.advanceTimersByTimeAsync(5_000)
    expect((await read).status).toBe(200)
    expect(calls.length).toBe(3)
    expect(waits).toEqual([3_000, 2_000])
  })

  it(`backs off 1, 2, 4, 8 and 16 seconds when no wait is given, then gives the refusal after ${RETRIES} more reads`, async () => {
    vi.useFakeTimers()
    const waits: number[] = []
    const { base, calls } = answers(answer(429))
    const read = pacedFetch(base, ms => waits.push(ms))("https://example.test/a")
    await vi.advanceTimersByTimeAsync(31_000)
    expect((await read).status).toBe(429)
    expect(calls.length).toBe(RETRIES + 1)
    expect(waits).toEqual([1_000, 2_000, 4_000, 8_000, 16_000])
  })

  it("never waits longer than five minutes for one answer", async () => {
    vi.useFakeTimers()
    const waits: number[] = []
    const { base } = answers(answer(429, "86400"), answer(200))
    const read = pacedFetch(base, ms => waits.push(ms))("https://example.test/a")
    await vi.advanceTimersByTimeAsync(LONGEST_WAIT_MS)
    expect((await read).status).toBe(200)
    expect(waits).toEqual([LONGEST_WAIT_MS])
  })

  it("sends a write again only when it was refused, since a write the service could not finish may have been made", async () => {
    vi.useFakeTimers()
    const unavailable = answers(answer(503, "1"), answer(200))
    const write = pacedFetch(unavailable.base)("https://example.test/a", { method: "PATCH" })
    await vi.advanceTimersByTimeAsync(1_000)
    expect((await write).status).toBe(503)
    expect(unavailable.calls).toEqual(["PATCH"])
    const refused = answers(answer(429, "1"), answer(200))
    const again = pacedFetch(refused.base)("https://example.test/a", { method: "PATCH" })
    await vi.advanceTimersByTimeAsync(1_000)
    expect((await again).status).toBe(200)
    expect(refused.calls).toEqual(["PATCH", "PATCH"])
  })

  it("counts a wait that Azure DevOps asked for as an answer, so a long wait does not stop the read", async () => {
    vi.useFakeTimers()
    const { base } = answers(answer(429, "120"), answer(200))
    const read = whileAnswering(pacedFetch(base)("https://example.test/a"), 60_000)
    await vi.advanceTimersByTimeAsync(121_000)
    expect((await read).status).toBe(200)
  })

  it("says how long it waits", () => {
    expect(waitWords(1_000)).toBe("Azure DevOps asked the page to slow down, so it reads again in 1 second.")
    expect(waitWords(2_500)).toBe("Azure DevOps asked the page to slow down, so it reads again in 3 seconds.")
  })
})
