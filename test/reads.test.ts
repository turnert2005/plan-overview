// How the page reads a large plan: every list page by page, never more than a few reads at once, the
// number of calls a large plan makes, and a read that goes on while Azure DevOps answers. Every read
// here is invented.

import { afterEach, describe, expect, it, vi } from "vitest"

import {
  allPages, allSkipped, MAX_PAGES, READS_AT_ONCE, RESULT_PAGE, RUN_PAGE, runProgressWords, runResults, tracked, whileAnswering, type Paged,
} from "../src/reads"

const page = <T>(items: T[], token?: string): Paged<T> => Object.assign(items, { continuationToken: token })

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
