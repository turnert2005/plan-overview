// The trend (src/trend.ts): the Analytics query, its answer as outcomes by day, and the forecast to
// the plan's end date. The rows are invented, in the shape Microsoft's sample query returns.

import { describe, expect, it } from "vitest"

import { addDays, daysBetween, forecast, readTrend, trendApply, trendStart, type TrendDay } from "../src/trend"
import type { Counts } from "../src/model"

const day = (date: string, passed: number, total = 20, notApplicable = 0): TrendDay => ({
  date, counts: { passed, failed: 0, blocked: 0, notRun: total - passed - notApplicable, notApplicable, total } as Counts,
})

describe("days", () => {
  it("counts whole days between two dates and adds days to a date", () => {
    expect(daysBetween("2026-11-28", "2026-12-03")).toBe(5)
    expect(daysBetween("2026-12-03", "2026-12-01")).toBe(-2)
    expect(addDays("2026-11-28", 5)).toBe("2026-12-03")
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28")
  })
})

describe("the Analytics query", () => {
  it("counts the plan's points by day and outcome between two dates", () => {
    expect(trendApply(41, "2026-11-01", "2026-12-03")).toBe(
      "filter(TestPlanId eq 41 and DateSK ge 20261101 and DateSK le 20261203)/groupby((DateSK, ResultOutcome), aggregate($count as Count))",
    )
  })

  it("starts at the plan's start, or 60 days back when the plan is older or has no start", () => {
    expect(trendStart("2026-11-20", "2026-12-03")).toBe("2026-11-20")
    expect(trendStart("2026-01-05", "2026-12-03")).toBe("2026-10-05")
    expect(trendStart(null, "2026-12-03")).toBe("2026-10-05")
  })
})

describe("reading the trend", () => {
  it("sorts each day's outcomes into the page's five and orders the days", () => {
    const days = readTrend({
      value: [
        { DateSK: 20261202, ResultOutcome: "Passed", Count: 4 },
        { DateSK: 20261201, ResultOutcome: "Passed", Count: 3 },
        { DateSK: 20261201, ResultOutcome: "Failed", Count: 2 },
        { DateSK: 20261201, ResultOutcome: "Error", Count: 1 },
        { DateSK: 20261201, ResultOutcome: "Blocked", Count: 1 },
        { DateSK: 20261201, ResultOutcome: "None", Count: 5 },
        { DateSK: 20261201, ResultOutcome: null, Count: 1 },
        { DateSK: 20261201, ResultOutcome: "NotApplicable", Count: 2 },
      ],
    })
    expect(days).toEqual([
      { date: "2026-12-01", counts: { passed: 3, failed: 3, blocked: 1, notRun: 6, notApplicable: 2, total: 15 } },
      { date: "2026-12-02", counts: { passed: 4, failed: 0, blocked: 0, notRun: 0, notApplicable: 0, total: 4 } },
    ])
  })

  it("skips a row it cannot read and gives no days for an answer it cannot read", () => {
    expect(readTrend({ value: [{ DateSK: "x", ResultOutcome: "Passed", Count: 1 }, { DateSK: 20261201, ResultOutcome: "Passed", Count: -1 }, { DateSK: 20261340, ResultOutcome: "Passed", Count: 1 }, null] })).toEqual([])
    expect(readTrend(null)).toEqual([])
    expect(readTrend({ value: "none" })).toEqual([])
  })
})

describe("the forecast", () => {
  it("carries the average daily change in passed over the last 7 days to the end date", () => {
    const days = [day("2026-11-24", 0), day("2026-11-26", 2), day("2026-12-01", 7), day("2026-12-03", 9)]
    // From 11/26 (2) to 12/3 (9) is 1 a day; 12/3 to 12/9 is 6 days, so 15.
    expect(forecast(days, "2026-12-09")).toEqual({ date: "2026-12-09", passed: 15, applicable: 20, perDay: 1 })
  })

  it("with no other day in the last 7, draws the change from the day before the last", () => {
    // From 11/1 (2) to 12/3 (10) is 8 in 32 days, a quarter a day; 4 more days adds 1.
    expect(forecast([day("2026-11-01", 2), day("2026-12-03", 10)], "2026-12-07")).toEqual({ date: "2026-12-07", passed: 11, applicable: 20, perDay: 0.25 })
  })

  it("rounds down, and never forecasts more than the applicable points or fewer than none", () => {
    expect(forecast([day("2026-12-01", 2), day("2026-12-03", 5)], "2026-12-04")?.passed).toBe(6)
    expect(forecast([day("2026-12-01", 2, 20, 5), day("2026-12-03", 12, 20, 5)], "2026-12-20")?.passed).toBe(15)
    expect(forecast([day("2026-12-01", 8), day("2026-12-03", 2)], "2026-12-20")?.passed).toBe(0)
  })

  it("has no forecast without two days, without an end date, or past the end date", () => {
    expect(forecast([day("2026-12-03", 5)], "2026-12-09")).toBeNull()
    expect(forecast([day("2026-12-01", 2), day("2026-12-03", 5)], null)).toBeNull()
    expect(forecast([day("2026-12-01", 2), day("2026-12-03", 5)], "2026-12-02")).toBeNull()
  })
})
