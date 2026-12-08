// How the page reads a plan (src/loading.ts): Try again after a first read fails, a read started later
// winning over one still running, and a read that fails after a good one keeping the page. Every plan
// and error here is invented.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { readFailureWords } from "../src/errors"
import { PICKER_PAUSE_MS, pickerPace, planLoads, type PlanScreen, type ReadPlan } from "../src/loading"
import { messageHtml, noPlansHtml } from "../src/render"

interface Plan {
  id: number
  name: string
}

// A read the test answers by hand, one at a time, in any order.
function reads() {
  const asked: (number | null)[] = []
  const pending: { resolve: (plan: Plan | null) => void; reject: (error: unknown) => void }[] = []
  const read: ReadPlan<Plan> = requested => {
    asked.push(requested)
    return new Promise((resolve, reject) => pending.push({ resolve, reject }))
  }
  return { read, asked, pending }
}

// A screen that records what the page would show.
function screen() {
  let shown: Plan | null = null
  const seen: string[] = []
  const s: PlanScreen<Plan> = {
    shownId: () => shown?.id ?? null,
    reading: () => seen.push("reading"),
    busy: again => seen.push(again ? "busy again" : "busy other"),
    progress: (done, total) => seen.push(`progress ${done} of ${total}`),
    show: (plan, again, focus) => {
      shown = plan
      seen.push(`show ${plan.name}${again ? " again" : ""}${focus ? ` focus ${focus}` : ""}`)
    },
    keep: (problem, again) => seen.push(`keep${again ? " again" : ""}: ${problem}`),
    failed: words => seen.push(`failed: ${words}`),
  }
  return { s, seen }
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0))
const last = (seen: string[]) => seen[seen.length - 1]
const DOWN = new Error("The service is not available.")

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("stepping through the plan picker", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("opens only the plan a viewer stops on after stepping with the keys, once they pause", () => {
    vi.useFakeTimers()
    const opened: number[] = []
    const picker = pickerPace(id => opened.push(id))
    for (const id of [2, 3, 4, 5]) {
      picker.stepped(id)
      vi.advanceTimersByTime(PICKER_PAUSE_MS - 1)
    }
    expect(opened).toEqual([])
    vi.advanceTimersByTime(1)
    expect(opened).toEqual([5])
    vi.advanceTimersByTime(PICKER_PAUSE_MS * 3)
    expect(opened).toEqual([5])
  })

  it("opens the plan stepped to at once on Enter, and only once", () => {
    vi.useFakeTimers()
    const opened: number[] = []
    const picker = pickerPace(id => opened.push(id))
    picker.flush()
    expect(opened).toEqual([])
    picker.stepped(7)
    picker.flush()
    expect(opened).toEqual([7])
    vi.advanceTimersByTime(PICKER_PAUSE_MS * 2)
    picker.flush()
    expect(opened).toEqual([7])
  })

  it("opens a plan picked from the open list at once, in place of one still waiting", () => {
    vi.useFakeTimers()
    const opened: number[] = []
    const picker = pickerPace(id => opened.push(id))
    picker.stepped(2)
    picker.picked(9)
    expect(opened).toEqual([9])
    vi.advanceTimersByTime(PICKER_PAUSE_MS * 2)
    expect(opened).toEqual([9])
  })
})

describe("Try again", () => {
  it("is offered when the first read fails, with why", async () => {
    const r = reads()
    const { s, seen } = screen()
    const loads = planLoads(r.read, s)
    const done = loads.load(7)
    expect(loads.isReading()).toBe(true)
    r.pending[0].reject(DOWN)
    await done
    expect(seen).toEqual(["reading", `failed: ${readFailureWords(DOWN, "the plan")}`])
    expect(loads.isReading()).toBe(false)
  })

  it("reads the plan of the failed read again and draws it", async () => {
    const r = reads()
    const { s, seen } = screen()
    const loads = planLoads(r.read, s)
    const first = loads.load(7)
    r.pending[0].reject(DOWN)
    await first
    const again = loads.retry()
    r.pending[1].resolve({ id: 7, name: "Checkout release" })
    await again
    expect(r.asked).toEqual([7, 7])
    expect(seen.slice(2)).toEqual(["reading", "show Checkout release"])
  })

  it("reads the plan changed last again when the failed read had no plan in its link", async () => {
    const r = reads()
    const { s } = screen()
    const loads = planLoads(r.read, s)
    const first = loads.load(null)
    r.pending[0].reject(DOWN)
    await first
    void loads.retry()
    expect(r.asked).toEqual([null, null])
  })

  it("is offered again when the read again fails too", async () => {
    const r = reads()
    const { s, seen } = screen()
    const loads = planLoads(r.read, s)
    const first = loads.load(7)
    r.pending[0].reject(DOWN)
    await first
    const second = loads.retry()
    r.pending[1].reject(DOWN)
    await second
    const third = loads.retry()
    r.pending[2].resolve({ id: 7, name: "Checkout release" })
    await third
    expect(r.asked).toEqual([7, 7, 7])
    expect(seen.filter(line => line.startsWith("failed"))).toHaveLength(2)
    expect(last(seen)).toBe("show Checkout release")
  })

  it("does nothing while a read runs", async () => {
    const r = reads()
    const { s, seen } = screen()
    const loads = planLoads(r.read, s)
    const first = loads.load(7)
    r.pending[0].reject(DOWN)
    await first
    const again = loads.retry()
    await loads.retry()
    await loads.retry()
    expect(r.asked).toEqual([7, 7])
    r.pending[1].resolve({ id: 7, name: "Checkout release" })
    await again
    expect(seen.filter(line => line === "reading")).toHaveLength(2)
  })

  it("draws as a button that names what it does, under the reason, which is escaped", () => {
    expect(messageHtml("It failed: <b>.", true, true)).toBe(
      '<p class="po-status" role="alert">It failed: &lt;b&gt;.</p><button type="button" data-action="retry">Try again</button>',
    )
    expect(messageHtml("This project has no test plans yet.")).toBe('<p class="po-status" role="status">This project has no test plans yet.</p>')
  })

  it("links a project with no plans to Test Plans, where a plan is made", () => {
    expect(noPlansHtml("https://dev.azure.com/example/Web%20%26%20App/")).toBe(
      '<p class="po-status" role="status">This project has no test plans yet. Create a test plan in ' +
        '<a href="https://dev.azure.com/example/Web%20%26%20App/_testPlans/execute" target="_blank" rel="noopener noreferrer">Test Plans</a>' +
        ", then open this page again.</p>",
    )
  })
})

describe("a plan read while a page is drawn", () => {
  async function drawn(r: ReturnType<typeof reads>, s: PlanScreen<Plan>) {
    const loads = planLoads(r.read, s)
    const first = loads.load(7)
    r.pending[0].resolve({ id: 7, name: "Checkout release" })
    await first
    return loads
  }

  it("keeps the page and says why when the read fails, until a read succeeds", async () => {
    const r = reads()
    const { s, seen } = screen()
    const loads = await drawn(r, s)
    const again = loads.load(7, "refresh")
    r.pending[1].reject(DOWN)
    await again
    expect(seen.slice(2)).toEqual(["busy again", `keep again: ${readFailureWords(DOWN, "the plan again")} The page still shows what it read before.`])
    const other = loads.load(8)
    r.pending[2].reject(DOWN)
    await other
    expect(last(seen)).toBe(`keep: ${readFailureWords(DOWN, "the plan you chose")} The page still shows what it read before.`)
  })

  it("draws only the read started last when an earlier one answers later", async () => {
    const r = reads()
    const { s, seen } = screen()
    const loads = await drawn(r, s)
    const slow = loads.load(8)
    const fast = loads.load(9, "picker")
    r.pending[2].resolve({ id: 9, name: "Loyalty release" })
    await fast
    expect(loads.isReading()).toBe(false)
    r.pending[1].resolve({ id: 8, name: "Old release" })
    await slow
    await settle()
    expect(seen.filter(line => line.startsWith("show"))).toEqual(["show Checkout release", "show Loyalty release focus picker"])
  })

  it("says the same plan was read again, so the page keeps its place", async () => {
    const r = reads()
    const { s, seen } = screen()
    const loads = await drawn(r, s)
    const again = loads.load(7)
    r.pending[1].resolve({ id: 7, name: "Checkout release" })
    await again
    expect(last(seen)).toBe("show Checkout release again")
  })

  it("shows how far the read has come only for the read started last", async () => {
    const progress: ((done: number, total: number) => void)[] = []
    const { s, seen } = screen()
    const loads = planLoads<Plan>((_, onRun) => {
      progress.push(onRun)
      return new Promise(() => undefined)
    }, s)
    void loads.load(7)
    void loads.load(8)
    progress[0](1, 4)
    progress[1](2, 4)
    expect(seen.filter(line => line.startsWith("progress"))).toEqual(["progress 2 of 4"])
  })

  it("leaves the screen to the read when it finds nothing to draw", async () => {
    const r = reads()
    const { s, seen } = screen()
    const loads = planLoads(r.read, s)
    const first = loads.load(null)
    r.pending[0].resolve(null)
    await first
    expect(seen).toEqual(["reading"])
    expect(loads.isReading()).toBe(false)
  })
})
