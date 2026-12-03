// The trend: the plan's outcomes by day from Analytics, and a forecast of how many points pass by
// the plan's end date. Pure: no SDK, no DOM, no clock; the caller says what day it is.

import { emptyCounts, outcomeOf, type Counts } from "./model"

export interface TrendDay {
  // The day, as yyyy-mm-dd.
  date: string
  counts: Counts
}

export interface Forecast {
  // The plan's end date, as yyyy-mm-dd.
  date: string
  // The points forecast to pass by then, rounded down.
  passed: number
  // The points that apply on the last day of the trend.
  applicable: number
  // The average daily change in passed points it is drawn from.
  perDay: number
}

const DAY_MS = 86_400_000
// How many days back the trend reaches at most, today included.
export const TREND_DAYS = 60
// How many days back the forecast's average reaches.
const FORECAST_DAYS = 7

const toTime = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)))

export function daysBetween(from: string, to: string): number {
  return Math.round((toTime(to) - toTime(from)) / DAY_MS)
}

export function addDays(date: string, days: number): string {
  return new Date(toTime(date) + days * DAY_MS).toISOString().slice(0, 10)
}

// The first day of the trend: the plan's start, or 59 days before today when the plan started
// earlier or has no start, so the trend never asks for more than 60 days.
export function trendStart(planStart: string | null, today: string): string {
  const earliest = addDays(today, 1 - TREND_DAYS)
  return planStart && planStart > earliest ? planStart : earliest
}

const dateSK = (date: string) => date.split("-").join("")

// The $apply of the Analytics query on TestPointHistorySnapshot: the plan's points counted by day
// and outcome. Microsoft's guidance is to use the snapshot only to aggregate, grouped by DateSK.
export function trendApply(planId: number, from: string, to: string): string {
  return `filter(TestPlanId eq ${planId} and DateSK ge ${dateSK(from)} and DateSK le ${dateSK(to)})` +
    "/groupby((DateSK, ResultOutcome), aggregate($count as Count))"
}

function dateOf(sk: unknown): string | null {
  const text = typeof sk === "number" && Number.isInteger(sk) ? String(sk) : typeof sk === "string" ? sk : ""
  if (!/^\d{8}$/.test(text)) return null
  const date = `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`
  // A date such as 20261340 does not survive the trip through a Date.
  return addDays(date, 0) === date ? date : null
}

// The Analytics answer as one TrendDay per day, in date order. A row it cannot read is left out.
export function readTrend(raw: unknown): TrendDay[] {
  const rows = raw && typeof raw === "object" ? (raw as { value?: unknown }).value : undefined
  if (!Array.isArray(rows)) return []
  const byDate = new Map<string, Counts>()
  for (const row of rows) {
    if (!row || typeof row !== "object") continue
    const { DateSK, ResultOutcome, Count } = row as Record<string, unknown>
    const date = dateOf(DateSK)
    if (!date || typeof Count !== "number" || !Number.isInteger(Count) || Count < 0) continue
    const counts = byDate.get(date) ?? emptyCounts()
    counts[outcomeOf(typeof ResultOutcome === "string" ? ResultOutcome : undefined)] += Count
    counts.total += Count
    byDate.set(date, counts)
  }
  return [...byDate].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, counts]) => ({ date, counts }))
}

// The passed points the plan reaches by its end date at the average daily change over the trend's
// last 7 days, rounded down and held between none and the points that apply. There is none with
// fewer than two days, with no end date, or when the trend's last day is past the end date.
export function forecast(days: readonly TrendDay[], endDate: string | null): Forecast | null {
  if (days.length < 2 || !endDate) return null
  const last = days[days.length - 1]
  if (endDate < last.date) return null
  const from = addDays(last.date, -FORECAST_DAYS)
  // The earliest day in the last 7, or the day before the last when no other day is in them.
  const base = days.slice(0, -1).find(d => d.date >= from) ?? days[days.length - 2]
  const perDay = (last.counts.passed - base.counts.passed) / daysBetween(base.date, last.date)
  const applicable = last.counts.total - last.counts.notApplicable
  const passed = Math.floor(last.counts.passed + perDay * daysBetween(last.date, endDate))
  return { date: endDate, passed: Math.min(applicable, Math.max(0, passed)), applicable, perDay }
}
