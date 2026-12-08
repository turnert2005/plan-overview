// The two charts of the page: the thin bar of a plan's outcomes, and its outcomes by day with the
// forecast to the end date. Each comes with a legend and words or a table beside it, so no outcome is
// read by color alone. The colors come from the stylesheet, by class. Pure: it returns strings.

import type { Counts, Outcome } from "./model"
import { addDays, daysBetween, type Forecast, type TrendDay } from "./trend"
import { OUTCOME_WORDS, OUTCOMES, countsWords, dayWords, escapeHtml, percentWords, shortDate, zonedDayWords } from "./words"

// The class that colors each outcome in the stylesheet.
export const OUTCOME_CLASS: Record<Outcome, string> = {
  passed: "po-passed",
  failed: "po-failed",
  blocked: "po-blocked",
  notRun: "po-notrun",
  notApplicable: "po-na",
}

const num = (n: number) => String(Math.round(n * 100) / 100)

export function legendHtml(items: readonly { cls: string; label: string; dashed?: boolean }[]): string {
  const item = (i: (typeof items)[number]) => `<li><span class="po-swatch ${i.cls}${i.dashed ? " po-dashed" : ""}"></span>${escapeHtml(i.label)}</li>`
  return `<ul class="po-legend">${items.map(item).join("")}</ul>`
}

const BAR_WIDTH = 1000
const BAR_GAP = 4

// A share of the applicable points, rounded down as the pass line is, so 99.9 never reads as 100.
function share(n: number, of: number): string {
  return of === 0 ? "0%" : percentWords(Math.floor((100 * n) / of), n)
}

// The legend of the plan's outcomes: each one's count and its share of the applicable points, so the
// shares match the pass line, and with buttons each outcome a point has shows its cases.
function outcomeLegend(counts: Counts, buttons: boolean): string {
  const applicable = counts.total - counts.notApplicable
  const shown = OUTCOMES.filter(o => o !== "notApplicable" || counts.notApplicable > 0)
  const items = shown.map(o => {
    const label = escapeHtml(`${OUTCOME_WORDS[o]} ${counts[o]}${o === "notApplicable" ? "" : ` (${share(counts[o], applicable)})`}`)
    const swatch = `<span class="po-swatch ${OUTCOME_CLASS[o]}"></span>`
    if (counts[o] === 0) return `<li class="po-zero">${swatch}${label}</li>`
    if (!buttons) return `<li>${swatch}${label}</li>`
    return `<li><button type="button" class="po-legend-button" data-action="filter" data-outcome="${o}" title="Show the cases with this outcome">${swatch}${label}</button></li>`
  })
  return `<ul class="po-legend">${items.join("")}</ul>`
}

// The plan's outcomes as one thin bar of parts in a fixed order, with a gap between parts and a legend
// of the counts. The bar stretches to its box, so its gaps and ends are drawn by the stylesheet's box.
export function outcomeBar(counts: Counts, buttons = false): string {
  const parts = OUTCOMES.filter(o => counts[o] > 0)
  const room = BAR_WIDTH - BAR_GAP * Math.max(0, parts.length - 1)
  let x = 0
  const rects = parts.map(o => {
    const width = (room * counts[o]) / counts.total
    const rect = `<rect class="${OUTCOME_CLASS[o]}" x="${num(x)}" y="0" width="${num(width)}" height="8"><title>${OUTCOME_WORDS[o]}: ${counts[o]} of ${counts.total}</title></rect>`
    x += width + BAR_GAP
    return rect
  })
  const track = parts.length ? "" : `<rect class="po-track" x="0" y="0" width="${BAR_WIDTH}" height="8"/>`
  const label = counts.total ? countsWords(counts) : "No points"
  return `<div class="po-barbox"><svg class="po-bar" viewBox="0 0 ${BAR_WIDTH} 8" preserveAspectRatio="none" role="img" aria-label="${label}">${track}${rects.join("")}</svg>` +
    `${outcomeLegend(counts, buttons)}</div>`
}

// A small bar for a row of a table, whose cells already hold the numbers, so it is hidden from a
// screen reader.
export function miniBar(counts: Counts): string {
  const parts = OUTCOMES.filter(o => counts[o] > 0)
  if (!parts.length) return ""
  const room = BAR_WIDTH - BAR_GAP * 2 * (parts.length - 1)
  let x = 0
  const rects = parts.map(o => {
    const width = (room * counts[o]) / counts.total
    const rect = `<rect class="${OUTCOME_CLASS[o]}" x="${num(x)}" y="0" width="${num(width)}" height="8"/>`
    x += width + BAR_GAP * 2
    return rect
  })
  return `<svg class="po-minibar" viewBox="0 0 ${BAR_WIDTH} 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">${rects.join("")}</svg>`
}

// Ticks from zero by 1, 2 or 5 times a power of ten, at most five steps, reaching at least the top.
export function niceTicks(top: number): number[] {
  const max = Math.max(1, top)
  let step = 1
  for (let power = 1; ; power *= 10) {
    const found = [1, 2, 5].map(m => m * power).find(s => Math.ceil(max / s) <= 5)
    if (found) {
      step = found
      break
    }
  }
  const ticks: number[] = []
  for (let t = 0; t < max + step; t += step) ticks.push(t)
  return ticks.filter((_, i) => i === 0 || ticks[i - 1] < max)
}

// The width the chart is drawn at when the page does not know its room, and the narrowest it draws
// at before it scales down whole. Drawn at its room, a unit is a pixel, so its words keep their size.
export const TREND_WIDTH = 960
const NARROWEST = 400
const LEFT = 40
const RIGHT = 110
const TOP = 24
const BOTTOM = 28
// Drawn from the back: passed last, so it sits on top.
const LINES: readonly Outcome[] = ["notRun", "blocked", "failed", "passed"]

// A label's height, and the width of one of its letters, near enough to keep labels apart.
const LABEL_H = 14
const LETTER_W = 7

export interface Spot {
  at: number
  size: number
  pinned?: boolean
}

// Where each spot ends up along one axis once none overlaps another by less than `gap`: a pinned spot
// stays put, and the others move apart between lo and hi, keeping the order they were wanted in.
// Spots wanted at the same place keep the order they were given in. Each way of setting the free spots
// around the pinned ones is tried, and the one that fits and moves the spots least is kept, so a label
// with no room on its own side of a pinned spot goes to the other side.
export function spread(wanted: readonly Spot[], lo: number, hi: number, gap = 2): number[] {
  const byPlace = (a: number, b: number) => wanted[a].at - wanted[b].at || a - b
  const all = wanted.map((_, i) => i)
  const free = all.filter(i => !wanted[i].pinned).sort(byPlace)
  const fixed = all.filter(i => wanted[i].pinned).sort(byPlace)
  const orders: number[][] = [all.slice().sort(byPlace)]
  const merge = (f: number, p: number, made: number[]): void => {
    if (f === free.length && p === fixed.length) orders.push(made)
    if (f < free.length) merge(f + 1, p, [...made, free[f]])
    if (p < fixed.length) merge(f, p + 1, [...made, fixed[p]])
  }
  merge(0, 0, [])
  let best: { at: number[]; cost: number } | null = null
  for (const order of orders) {
    const at = settle(wanted, order, lo, hi, gap)
    let crowded = 0
    for (let k = 1; k < order.length; k++) {
      const [a, b] = [order[k - 1], order[k]]
      if ((wanted[a].size + wanted[b].size) / 2 + gap - (at[b] - at[a]) > 0.01 && !(wanted[a].pinned && wanted[b].pinned)) crowded++
    }
    const cost = crowded * 1e6 + at.reduce((n, v, i) => n + Math.abs(v - wanted[i].at), 0)
    if (!best || cost < best.cost) best = { at, cost }
  }
  return best!.at
}

// The spots moved apart in one order, a pair at a time, until none overlaps or no more can be done.
function settle(wanted: readonly Spot[], order: readonly number[], lo: number, hi: number, gap: number): number[] {
  const at = wanted.map(w => w.at)
  for (let round = 0; round < 200; round++) {
    let moved = false
    for (let k = 1; k < order.length; k++) {
      const [a, b] = [order[k - 1], order[k]]
      const short = (wanted[a].size + wanted[b].size) / 2 + gap - (at[b] - at[a])
      if (short <= 0.01 || (wanted[a].pinned && wanted[b].pinned)) continue
      moved = true
      if (wanted[a].pinned) at[b] += short
      else if (wanted[b].pinned) at[a] -= short
      else {
        at[a] -= short / 2
        at[b] += short / 2
      }
    }
    for (const i of order) if (!wanted[i].pinned) at[i] = Math.min(hi - wanted[i].size / 2, Math.max(lo + wanted[i].size / 2, at[i]))
    if (!moved) break
  }
  return at
}

const lineWords = (c: Counts) => `${c.passed} passed, ${c.failed} failed, ${c.blocked} blocked, ${c.notRun} not run`

export const trendLegend = (forecast: boolean): string =>
  legendHtml([
    ...["passed", "failed", "blocked", "notRun"].map(o => ({ cls: OUTCOME_CLASS[o as Outcome], label: OUTCOME_WORDS[o as Outcome] })),
    ...(forecast ? [{ cls: OUTCOME_CLASS.passed, label: "Forecast of passed", dashed: true }] : []),
  ])

// The plan's outcomes by day as one line each, reaching to the end date with the forecast of passed
// points dashed. A day's counts show on hover, and the table beside the chart holds every number.
// Analytics counts each day in the organization's time zone, while the end date and the forecast are
// days of the viewer's time zone, so each names its zone. Nothing is drawn with fewer than two days.
export function trendChart(days: readonly TrendDay[], forecast: Forecast | null, endDate: string | null, locale = "en-US", timeZone?: string, width = TREND_WIDTH): string {
  if (days.length < 2) return ""
  const W = Math.max(NARROWEST, Math.round(width))
  // A quarter as high as it is wide, between 220 and 320, so a wide chart is not flat.
  const H = Math.min(320, Math.max(220, Math.round(W / 4)))
  const first = days[0].date
  const last = days[days.length - 1]
  const end = endDate && endDate > last.date ? endDate : last.date
  const span = daysBetween(first, end)
  const plotW = W - LEFT - RIGHT
  const plotH = H - TOP - BOTTOM
  const bottom = TOP + plotH
  const x = (date: string) => LEFT + (daysBetween(first, date) / span) * plotW
  const top = Math.max(...days.map(d => d.counts.total - d.counts.notApplicable), forecast?.applicable ?? 0)
  const ticks = niceTicks(top)
  const y = (n: number) => TOP + plotH - (n / ticks[ticks.length - 1]) * plotH

  const grid = ticks.map(t =>
    `<line class="po-grid" x1="${LEFT}" x2="${W - RIGHT}" y1="${num(y(t))}" y2="${num(y(t))}"/>` +
    `<text class="po-axis" x="${LEFT - 8}" y="${num(y(t) + 4)}" text-anchor="end">${t}</text>`).join("")

  // A date at most every 100 units, so the dates never run into each other on a narrow chart.
  const most = Math.max(2, Math.floor(plotW / 100))
  const step = [1, 2, 7, 14, 28, 56, 112].find(s => span / s <= most) ?? 182
  const xTicks: string[] = []
  for (let d = first; d < end; d = addDays(d, step)) if (x(end) - x(d) >= 48) xTicks.push(d)
  xTicks.push(end)
  const axis = xTicks.map(d => `<text class="po-axis" x="${num(x(d))}" y="${H - 8}" text-anchor="middle">${escapeHtml(shortDate(d, locale))}</text>`).join("")

  const endLine = endDate && endDate >= first
    ? `<line class="po-end" x1="${num(x(endDate))}" x2="${num(x(endDate))}" y1="${TOP}" y2="${bottom}"/>` +
      `<text class="po-axis" x="${num(x(endDate))}" y="${TOP - 8}" text-anchor="end">End ${escapeHtml(zonedDayWords(endDate, locale, timeZone))}</text>`
    : ""

  const lines = LINES.map(o => {
    const d = days.map((day, i) => `${i ? "L" : "M"}${num(x(day.date))},${num(y(day.counts[o]))}`).join("")
    return `<path class="po-line ${OUTCOME_CLASS[o]}" d="${d}"/>`
  }).join("")

  const lx = x(last.date)
  const ly = y(last.counts.passed)
  const dots = LINES.map(o => `<circle class="po-dot ${OUTCOME_CLASS[o]}" cx="${num(lx)}" cy="${num(y(last.counts[o]))}" r="4"/>`).join("")
  const passedLabelY = ly - 10 < TOP + 4 ? ly + 18 : ly - 10
  const passedLabel = `<text class="po-label" x="${num(lx - 8)}" y="${num(passedLabelY)}" text-anchor="end">${last.counts.passed} passed</text>`

  // The other lines are named at their ends too, in a column right of the last day, so no line is told
  // from another by color alone. The names keep apart from each other and clear of the passed point,
  // the forecast line over the column, and the forecast's label when it is that close.
  const named = LINES.filter(o => o !== "passed").map(o => ({ o, words: `${last.counts[o]} ${OUTCOME_WORDS[o].toLowerCase()}` }))
  const wide = Math.max(...named.map(n => n.words.length)) * LETTER_W
  const clear: Spot[] = []
  const keepOff = (from: number, to: number) => clear.push({ at: (from + to) / 2, size: to - from, pinned: true })
  if (forecast) {
    const fx = x(forecast.date)
    const fy = y(forecast.passed)
    const along = (dx: number) => (fx > lx ? ly + (fy - ly) * Math.min(1, dx / (fx - lx)) : ly)
    const ys = [ly, along(8), along(8 + wide)]
    keepOff(Math.min(...ys) - 4, Math.max(...ys) + 6)
    if (fx - lx < wide) keepOff(fy - 9, fy + 5)
  } else {
    keepOff(ly - 6, ly + 6)
  }
  const placed = spread([...clear, ...named.map(n => ({ at: y(last.counts[n.o]), size: LABEL_H }))], TOP, bottom + 8)
  const endLabels = named.map((n, i) => `<text class="po-label" x="${num(lx + 8)}" y="${num(placed[clear.length + i] + 4)}">${n.words}</text>`).join("")

  const projected = forecast
    ? `<path class="po-forecast" d="M${num(lx)},${num(ly)}L${num(x(forecast.date))},${num(y(forecast.passed))}"/>` +
      `<circle class="po-forecast-dot" cx="${num(x(forecast.date))}" cy="${num(y(forecast.passed))}" r="4"/>` +
      `<text class="po-label" x="${num(x(forecast.date) + 8)}" y="${num(y(forecast.passed) + 4)}">${forecast.passed} forecast</text>`
    : ""

  const hits = days.map((day, i) => {
    const cx = x(day.date)
    const before = i > 0 ? (cx - x(days[i - 1].date)) / 2 : (x(days[1].date) - cx) / 2
    const after = i < days.length - 1 ? (x(days[i + 1].date) - cx) / 2 : before
    const left = Math.max(0, cx - before)
    const right = Math.min(W, cx + after)
    return `<g class="po-hit"><title>${escapeHtml(dayWords(day.date, locale))}: ${lineWords(day.counts)}</title>` +
      `<rect x="${num(left)}" y="${TOP}" width="${num(right - left)}" height="${plotH}" fill="transparent"/>` +
      `<line class="po-cross" x1="${num(cx)}" x2="${num(cx)}" y1="${TOP}" y2="${bottom}"/></g>`
  }).join("")

  const summary = `Outcomes by day from ${dayWords(first, locale)} to ${dayWords(last.date, locale)}, in the organization's time zone. On the last day ${lineWords(last.counts)}.` +
    (forecast ? ` ${forecast.passed} of ${forecast.applicable} are forecast to pass by ${zonedDayWords(forecast.date, locale, timeZone)}.` : "")

  return `<svg class="po-trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(summary)}">` +
    grid + axis + endLine + lines + projected + dots + passedLabel + endLabels + hits + "</svg>"
}

// The trend's numbers as a table, in date order, folded away under the chart.
export function trendTable(days: readonly TrendDay[], locale = "en-US"): string {
  const head = ["Day", "Passed", "Failed", "Blocked", "Not run"].map(h => `<th scope="col">${h}</th>`).join("")
  const rows = days.map(d =>
    `<tr><th scope="row">${escapeHtml(dayWords(d.date, locale))}</th>` +
    [d.counts.passed, d.counts.failed, d.counts.blocked, d.counts.notRun].map(n => `<td class="po-num">${n}</td>`).join("") + "</tr>").join("")
  return `<details class="po-details"><summary>Show the trend as a table</summary><table class="po-table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></details>`
}
