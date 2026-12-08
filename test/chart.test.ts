// The two charts of the page (src/chart.ts): the thin bar of a plan's outcomes, and the trend by day
// with its forecast, each with a legend and a table so no outcome is read by color alone.

import { describe, expect, it } from "vitest"

import { niceTicks, outcomeBar, spread, trendChart, trendTable } from "../src/chart"
import { DEFAULT_SETTINGS } from "../src/gonogo"
import { passPercent } from "../src/model"
import { overview } from "../src/overview"
import { SAMPLE_SINCE, samplePlan } from "../src/sample"
import type { TrendDay } from "../src/trend"
import { passWords } from "../src/words"

const count = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].length

describe("the outcome bar", () => {
  const counts = { passed: 6, failed: 3, blocked: 3, notRun: 1, notApplicable: 1, total: 14 }

  it("draws one part for each outcome a point has, named for a screen reader", () => {
    const bar = outcomeBar(counts)
    expect(bar).toContain('aria-label="6 passed, 3 failed, 3 blocked, 1 not run, 1 not applicable"')
    expect(count(bar, /<rect class="po-(passed|failed|blocked|notrun|na)"/g)).toBe(5)
    expect(bar).toContain("<title>Passed: 6 of 14</title>")
  })

  it("leaves a gap between the parts and fills the width", () => {
    const widths = [...outcomeBar(counts).matchAll(/<rect class="po-[a-z]+" x="[\d.]+" y="0" width="([\d.]+)"/g)].map(m => Number(m[1]))
    expect(widths).toHaveLength(5)
    expect(widths.reduce((a, b) => a + b, 0) + 4 * 4).toBeCloseTo(1000, 1)
    expect(widths[0]).toBeCloseTo((984 * 6) / 14, 1)
  })

  it("draws no part for an outcome no point has, and an empty track with no points", () => {
    expect(count(outcomeBar({ passed: 2, failed: 0, blocked: 0, notRun: 2, notApplicable: 0, total: 4 }), /<rect class="po-/g)).toBe(2)
    const empty = outcomeBar({ passed: 0, failed: 0, blocked: 0, notRun: 0, notApplicable: 0, total: 0 })
    expect(empty).toContain('aria-label="No points"')
    expect(empty).toContain('class="po-track"')
  })

  it("has a legend with each outcome's count", () => {
    const bar = outcomeBar(counts)
    expect(bar).toContain('class="po-legend"')
    for (const label of ["Passed 6", "Failed 3", "Blocked 3", "Not run 1", "Not applicable 1"]) expect(bar).toContain(label)
  })

  it("gives each applicable outcome its share of the applicable points, so the shares match the pass line", () => {
    const bar = outcomeBar(counts)
    for (const label of ["Passed 6 (46%)", "Failed 3 (23%)", "Blocked 3 (23%)", "Not run 1 (7%)", "Not applicable 1<"]) expect(bar).toContain(label)
    expect(outcomeBar({ passed: 999, failed: 1, blocked: 0, notRun: 0, notApplicable: 0, total: 1000 })).toContain("Passed 999 (99%)")
    expect(outcomeBar({ passed: 999, failed: 1, blocked: 0, notRun: 0, notApplicable: 0, total: 1000 })).toContain("Failed 1 (&lt;1%)")
  })

  it("gives the same pass share as the pass line, for every count of up to 120 applicable points", () => {
    for (let applicable = 1; applicable <= 120; applicable++) {
      for (let passed = 0; passed <= applicable; passed++) {
        const counts = { passed, failed: applicable - passed, blocked: 0, notRun: 0, notApplicable: 2, total: applicable + 2 }
        const line = passWords(counts, passPercent(counts)).match(/\((.+)\)\.$/)![1]
        expect(outcomeBar(counts)).toContain(`Passed ${passed} (${line.replace("<", "&lt;")})`)
      }
    }
  })

  it("mutes an outcome no point has, and makes each other outcome a button that shows its cases when asked", () => {
    const some = { passed: 2, failed: 0, blocked: 1, notRun: 0, notApplicable: 0, total: 3 }
    expect(outcomeBar(some)).toContain('<li class="po-zero"><span class="po-swatch po-failed"></span>Failed 0 (0%)</li>')
    expect(outcomeBar(some)).not.toContain("<button")
    const buttons = outcomeBar(some, true)
    expect(buttons).toContain('<li><button type="button" class="po-legend-button" data-action="filter" data-outcome="blocked" title="Show the cases with this outcome"><span class="po-swatch po-blocked"></span>Blocked 1 (33%)</button></li>')
    expect(count(buttons, /<button/g)).toBe(2)
    expect(buttons).toContain('<li class="po-zero"><span class="po-swatch po-notrun"></span>Not run 0 (0%)</li>')
  })
})

describe("the ticks of the trend's axis", () => {
  it("steps by 1, 2 or 5 times a power of ten, at most five steps, from zero", () => {
    expect(niceTicks(13)).toEqual([0, 5, 10, 15])
    expect(niceTicks(4)).toEqual([0, 1, 2, 3, 4])
    expect(niceTicks(100)).toEqual([0, 20, 40, 60, 80, 100])
    expect(niceTicks(0)).toEqual([0, 1])
  })
})

describe("labels spread apart", () => {
  it("moves labels that overlap apart, in the order they were wanted", () => {
    const at = spread([{ at: 10, size: 14 }, { at: 12, size: 14 }, { at: 14, size: 14 }], 0, 100)
    expect(at[1] - at[0]).toBeGreaterThanOrEqual(15.99)
    expect(at[2] - at[1]).toBeGreaterThanOrEqual(15.99)
  })

  it("keeps a pinned spot where it is, and puts a label wanted at the same place after it", () => {
    const at = spread([{ at: 50, size: 12, pinned: true }, { at: 50, size: 14 }], 0, 100)
    expect(at[0]).toBe(50)
    expect(at[1]).toBeGreaterThanOrEqual(64.99)
  })

  it("puts labels on the other side of a pinned spot when its own side has no room", () => {
    const at = spread([{ at: 95, size: 12, pinned: true }, { at: 95, size: 14 }, { at: 95, size: 14 }], 0, 100)
    expect(at[0]).toBe(95)
    expect(at[2]).toBeLessThanOrEqual(95 - 13 - 2 + 0.01)
    expect(at[2] - at[1]).toBeGreaterThanOrEqual(15.99)
  })

  it("keeps labels between the bounds, moving the others up to make room", () => {
    const at = spread([{ at: 99, size: 14 }, { at: 99, size: 14 }, { at: 99, size: 14 }], 0, 100)
    expect(Math.max(...at)).toBeLessThanOrEqual(93)
    expect(at[2] - at[1]).toBeGreaterThanOrEqual(15.99)
    expect(at[1] - at[0]).toBeGreaterThanOrEqual(15.99)
  })
})

describe("the trend chart", () => {
  const o = overview(samplePlan(), DEFAULT_SETTINGS, SAMPLE_SINCE)
  const days = o.facts.trend!
  const svg = trendChart(days, o.forecast, "2026-12-11", "en-US", "UTC")

  it("draws a line for passed, failed, blocked and not run, with a dot at each end", () => {
    expect(count(svg, /<path class="po-line po-(passed|failed|blocked|notrun)"/g)).toBe(4)
    expect(count(svg, /<circle class="po-dot /g)).toBe(4)
  })

  it("draws the forecast as a dashed line to the end date, labeled with its count", () => {
    expect(svg).toContain('<path class="po-forecast"')
    expect(svg).toContain(">9 forecast</text>")
    expect(svg).toContain(">End Fri 12/11 UTC</text>")
  })

  it("names every line at its end, so no line is told by color alone", () => {
    const last = days[days.length - 1].counts
    expect(svg).toContain(">6 passed</text>")
    for (const words of [`${last.failed} failed`, `${last.blocked} blocked`, `${last.notRun} not run`]) expect(svg).toContain(`>${words}</text>`)
  })

  it("keeps the names apart, and clear of the forecast line, when the lines end close together", () => {
    const day = (date: string, passed: number, failed: number, blocked: number, notRun: number): TrendDay =>
      ({ date, counts: { passed, failed, blocked, notRun, notApplicable: 0, total: passed + failed + blocked + notRun } })
    const cases = [
      { days: [day("2026-11-23", 0, 0, 0, 12), day("2026-12-03", 5, 0, 0, 7)], end: "2026-12-04", forecast: { date: "2026-12-04", passed: 9, applicable: 12, perDay: 4 } },
      { days: [day("2026-11-23", 0, 0, 0, 12), day("2026-12-03", 5, 1, 0, 6)], end: "2026-12-11", forecast: { date: "2026-12-11", passed: 12, applicable: 12, perDay: 1 } },
      { days: [day("2026-11-23", 0, 0, 0, 0), day("2026-12-03", 0, 0, 0, 0)], end: null, forecast: null },
      { days: [day("2026-11-23", 0, 0, 0, 4), day("2026-12-03", 1, 1, 1, 1)], end: null, forecast: null },
    ]
    for (const c of cases) {
      const drawn = trendChart(c.days, c.forecast, c.end)
      const labels = [...drawn.matchAll(/<text class="po-label" x="([\d.]+)" y="([\d.]+)">([^<]+)<\/text>/g)]
        .map(m => ({ x: Number(m[1]), y: Number(m[2]), w: m[3].length * 7, words: m[3] }))
      expect(labels.filter(l => !l.words.endsWith("forecast"))).toHaveLength(3)
      for (const a of labels) for (const b of labels) {
        if (a === b || a.x + a.w <= b.x || b.x + b.w <= a.x) continue
        expect(Math.abs(a.y - b.y), `${a.words} and ${b.words}`).toBeGreaterThanOrEqual(14)
      }
      const line = /<path class="po-forecast" d="M([\d.]+),([\d.]+)L([\d.]+),([\d.]+)"/.exec(drawn)
      if (!line) continue
      const [x1, y1, x2, y2] = line.slice(1).map(Number)
      for (const l of labels.filter(l => !l.words.endsWith("forecast"))) {
        for (let x = Math.max(l.x, x1); x <= Math.min(l.x + l.w, x2); x++) {
          const at = y1 + ((y2 - y1) * (x - x1)) / (x2 - x1)
          expect(at < l.y - 11 || at > l.y + 3, `${l.words} crosses the forecast`).toBe(true)
        }
      }
    }
  })

  it("names each day's counts on hover", () => {
    expect(count(svg, /<g class="po-hit">/g)).toBe(9)
    expect(svg).toContain("<title>Mon 11/30: 4 passed, 1 failed, 1 blocked, 7 not run</title>")
  })

  it("is one image for a screen reader, with the table for the numbers", () => {
    expect(svg).toMatch(/^<svg class="po-trend" viewBox="0 0 \d+ \d+" role="img" aria-label="Outcomes by day from Mon 11\/23 to Thu 12\/3, in the organization&#39;s time zone\./)
  })

  // The days come from Analytics, which counts them in the organization's time zone, while the end
  // date and its forecast are days of the viewer's own time zone, so each says which zone it is in.
  it("names the viewer's time zone on the end date and the forecast, and the organization's on the days", () => {
    const zoned = trendChart(days, o.forecast, "2026-12-11", "en-US", "America/Chicago")
    expect(zoned).toContain(">End Fri 12/11 CST</text>")
    expect(zoned).toContain("are forecast to pass by Fri 12/11 CST.")
    expect(zoned).toContain("<title>Mon 11/30: ")
  })

  it("draws no forecast when there is none, and ends at the last day with no end date", () => {
    const bare = trendChart(days, null, null)
    expect(bare).not.toContain("po-forecast")
    expect(bare).not.toContain("End ")
    expect(bare).toContain(">12/3</text>")
  })

  it("draws nothing with fewer than two days", () => {
    expect(trendChart(days.slice(0, 1), null, null)).toBe("")
  })

  it("is drawn at the width it is given, a unit to a pixel, and no narrower than 400", () => {
    const viewBox = (width?: number) => /viewBox="0 0 (\d+) (\d+)"/.exec(trendChart(days, o.forecast, "2026-12-11", "en-US", "UTC", width))!.slice(1).map(Number)
    expect(viewBox()).toEqual([960, 240])
    expect(viewBox(1400)).toEqual([1400, 320])
    expect(viewBox(640.4)).toEqual([640, 220])
    expect(viewBox(250)).toEqual([400, 220])
  })

  it("shows fewer dates on a narrow chart, so none run into another", () => {
    const dates = (width: number) => count(trendChart(days, o.forecast, "2026-12-11", "en-US", "UTC", width), /<text class="po-axis" x="[\d.]+" y="\d+" text-anchor="middle">/g)
    expect(dates(400)).toBeLessThan(dates(960))
    expect(dates(400)).toBeGreaterThanOrEqual(2)
  })

  it("has a table of the same days, in date order", () => {
    const table = trendTable(days)
    expect(table).toContain("<summary>Show the trend as a table</summary>")
    expect(count(table, /<tr><th scope="row">/g)).toBe(9)
    expect(table.indexOf("Mon 11/23")).toBeLessThan(table.indexOf("Thu 12/3"))
  })
})
