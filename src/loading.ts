// Reading a plan for the page, apart from the page itself so it can be tested. A read started later
// wins over one still running. When the first read fails, the page offers Try again for the same plan,
// and Try again does nothing while a read runs. When a read fails after one succeeded, the page keeps
// what it read before and says why.

import { readFailureWords } from "./errors"

// Reads a plan, or the plan changed last when none is asked for, and says how far it has come. Null
// means the read found nothing to draw and has said so on the screen itself.
export type ReadPlan<T> = (requested: number | null, onRun: (done: number, total: number) => void) => Promise<T | null>

// What the page shows at each step of a read.
export interface PlanScreen<T> {
  // The id of the plan on the screen, or null before a read has succeeded.
  shownId(): number | null
  // The first read, with nothing on the screen yet.
  reading(): void
  // A read while a plan is on the screen: the same plan again, or another.
  busy(again: boolean): void
  progress(done: number, total: number): void
  // A read succeeded.
  show(data: T, again: boolean, focus?: string): void
  // A read failed while a plan is on the screen, which stays, with why.
  keep(problem: string, again: boolean, focus?: string): void
  // The first read failed: why, with Try again.
  failed(words: string): void
}

export interface PlanLoads {
  load(requested: number | null, focus?: string): Promise<void>
  // Reads the plan of the failed first read again. It does nothing while a read runs.
  retry(): Promise<void>
  isReading(): boolean
}

// How long the picker waits, after a key moves it, before it opens the plan it stopped on.
export const PICKER_PAUSE_MS = 700

export interface PickerPace {
  // A key moved the picker to this plan, which opens once the viewer pauses.
  stepped(planId: number): void
  // The viewer picked this plan from the open list, so it opens at once.
  picked(planId: number): void
  // Enter: the plan a key moved the picker to opens at once, if one waits.
  flush(): void
}

// Opens the plans a viewer chooses in the picker. Stepping past many plans with the keys opens only the
// one the viewer stops on, so it starts one read instead of one for each plan passed.
export function pickerPace(open: (planId: number) => void, pauseMs = PICKER_PAUSE_MS): PickerPace {
  let waiting: number | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  const flush = () => {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
    if (waiting === null) return
    const planId = waiting
    waiting = null
    open(planId)
  }
  return {
    stepped(planId) {
      if (timer !== undefined) clearTimeout(timer)
      waiting = planId
      timer = setTimeout(flush, pauseMs)
    },
    picked(planId) {
      waiting = planId
      flush()
    },
    flush,
  }
}

export function planLoads<T>(read: ReadPlan<T>, screen: PlanScreen<T>): PlanLoads {
  let loads = 0
  let reading = false
  let retryPlan: number | null = null

  async function load(requested: number | null, focus?: string): Promise<void> {
    const mine = ++loads
    const shown = screen.shownId()
    const again = shown !== null && requested === shown
    if (shown !== null) screen.busy(again)
    else screen.reading()
    reading = true
    try {
      const data = await read(requested, (done, total) => {
        if (mine === loads) screen.progress(done, total)
      })
      if (mine !== loads || !data) return
      screen.show(data, again, focus)
    } catch (error) {
      if (mine !== loads) return
      console.error("Test Plan Overview could not read the plan.", error)
      if (shown === null) {
        retryPlan = requested
        return screen.failed(readFailureWords(error, "the plan"))
      }
      screen.keep(`${readFailureWords(error, again ? "the plan again" : "the plan you chose")} The page still shows what it read before.`, again, focus)
    } finally {
      if (mine === loads) reading = false
    }
  }

  return {
    load,
    retry: () => (reading ? Promise.resolve() : load(retryPlan)),
    isReading: () => reading,
  }
}
