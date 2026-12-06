// The two charts of the page (src/chart.ts): the thin bar of a plan's outcomes, and the trend by day
// with its forecast, each with a legend and a table so no outcome is read by color alone.

import { describe, expect, it } from "vitest"

import { niceTicks, outcomeBar, trendChart, trendTable } from "../src/chart"
import { DEFAULT_SETTINGS } from "../src/gonogo"
import { overview } from "../src/overview"
import { SAMPLE_SINCE, samplePlan } from "../src/sample"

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
    for (const label of ["Passed 6 (46%)", "Failed 3 (23%)", "Blocked 3 (23%)", "Not run 1 (8%)", "Not applicable 1<"]) expect(bar).toContain(label)
    expect(outcomeBar({ passed: 999, failed: 1, blocked: 0, notRun: 0, notApplicable: 0, total: 1000 })).toContain("Passed 999 (&gt;99%)")
    expect(outcomeBar({ passed: 999, failed: 1, blocked: 0, notRun: 0, notApplicable: 0, total: 1000 })).toContain("Failed 1 (&lt;1%)")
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

describe("the trend chart", () => {
  const o = overview(samplePlan(), DEFAULT_SETTINGS, SAMPLE_SINCE)
  const days = o.facts.trend!
  const svg = trendChart(days, o.forecast, "2026-12-11")

  it("draws a line for passed, failed, blocked and not run, with a dot at each end", () => {
    expect(count(svg, /<path class="po-line po-(passed|failed|blocked|notrun)"/g)).toBe(4)
    expect(count(svg, /<circle class="po-dot /g)).toBe(4)
  })

  it("draws the forecast as a dashed line to the end date, labeled with its count", () => {
    expect(svg).toContain('<path class="po-forecast"')
    expect(svg).toContain(">9 forecast</text>")
    expect(svg).toContain(">End Fri 12/11</text>")
  })

  it("labels the passed line at its end", () => {
    expect(svg).toContain(">6 passed</text>")
  })

  it("names each day's counts on hover", () => {
    expect(count(svg, /<g class="po-hit">/g)).toBe(9)
    expect(svg).toContain("<title>Mon 11/30: 4 passed, 1 failed, 1 blocked, 7 not run</title>")
  })

  it("is one image for a screen reader, with the table for the numbers", () => {
    expect(svg).toMatch(/^<svg class="po-trend" viewBox="0 0 \d+ \d+" role="img" aria-label="Outcomes by day from Mon 11\/23 to Thu 12\/3\./)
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
    const viewBox = (width?: number) => /viewBox="0 0 (\d+) (\d+)"/.exec(trendChart(days, o.forecast, "2026-12-11", "en-US", width))!.slice(1).map(Number)
    expect(viewBox()).toEqual([960, 240])
    expect(viewBox(1400)).toEqual([1400, 320])
    expect(viewBox(640.4)).toEqual([640, 220])
    expect(viewBox(250)).toEqual([400, 220])
  })

  it("shows fewer dates on a narrow chart, so none run into another", () => {
    const dates = (width: number) => count(trendChart(days, o.forecast, "2026-12-11", "en-US", width), /<text class="po-axis" x="[\d.]+" y="\d+" text-anchor="middle">/g)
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
