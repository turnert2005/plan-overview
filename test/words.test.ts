// The words the page uses for days, times, counts and outcomes, and the escaping of every text from
// Azure DevOps or from a team (src/words.ts).

import { describe, expect, it } from "vitest"

import { configurationName, countsWords, dayWords, escapeHtml, NO_REASON, notRunRateWords, passWords, reasonsWords, percentWords, plural, shortDate, spanWords, startOfDayIn, timeWords, unbroken, wallClock, zonedDayWords, zonedSpanWords, zoneWords } from "../src/words"

describe("escaping", () => {
  it("escapes the five characters that can break out of text or an attribute", () => {
    expect(escapeHtml(`<img src=x onerror="a('b')"> & c`)).toBe("&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt; &amp; c")
  })
})

describe("days and times", () => {
  it("names a day by its weekday and date, and a span by its two ends", () => {
    expect(dayWords("2026-11-23")).toBe("Mon 11/23")
    expect(shortDate("2026-12-11")).toBe("12/11")
    expect(spanWords("2026-11-23", "2026-12-11")).toBe("Mon 11/23 to Fri 12/11")
    expect(spanWords("2026-11-23", "2026-11-23")).toBe("Mon 11/23")
  })

  it("names a day of the viewer's time zone with that zone, as it stands at noon that day", () => {
    expect(zonedDayWords("2026-12-20", "en-US", "America/Chicago")).toBe("Sun 12/20 CST")
    expect(zonedDayWords("2026-07-04", "en-US", "America/Chicago")).toBe("Sat 7/4 CDT")
    expect(zonedDayWords("2026-12-20", "en-US", "UTC")).toBe("Sun 12/20 UTC")
    expect(zonedDayWords("2026-12-20", "en-US", "Asia/Kolkata")).toBe("Sun 12/20 GMT+5:30")
    // The clocks change in the night, so the day of a change has the zone of the hours after it.
    expect(zoneWords("2026-10-31", "en-US", "America/Chicago")).toBe("CDT")
    expect(zoneWords("2026-11-01", "en-US", "America/Chicago")).toBe("CST")
    expect(zoneWords("2026-09-26", "en-US", "Pacific/Auckland")).toBe("GMT+12")
    expect(zoneWords("2026-09-27", "en-US", "Pacific/Auckland")).toBe("GMT+13")
    expect(zoneWords("2026-12-20", "en-US", "Pacific/Kiritimati")).toBe("GMT+14")
    expect(zoneWords("2026-12-20", "en-US", "Etc/GMT+12")).toBe("GMT-12")
  })

  it("names the zone once after a span, or after each end when the clocks change between them", () => {
    expect(zonedSpanWords("2026-11-23", "2026-12-11", "en-US", "America/Chicago")).toBe("Mon 11/23 to Fri 12/11 CST")
    expect(zonedSpanWords("2026-10-26", "2026-11-13", "en-US", "America/Chicago")).toBe("Mon 10/26 CDT to Fri 11/13 CST")
    expect(zonedSpanWords("2026-12-11", "2026-12-11", "en-US", "UTC")).toBe("Fri 12/11 UTC")
  })

  it("names a time by its day, hour and time zone, in the zone given, with plain spaces", () => {
    expect(timeWords("2026-12-02T17:05:00.000Z", "en-US", "UTC")).toBe("Wed 12/2, 5:05 PM UTC")
    expect(timeWords("2026-12-03T02:00:00.000Z", "en-US", "America/Denver")).toBe("Wed 12/2, 7:00 PM MST")
  })

  it("says nothing for a time it cannot read", () => {
    expect(timeWords("yesterday")).toBe("")
  })

  it("holds a time, a day or a count together for a printed page, so its line breaks only after a comma", () => {
    expect(unbroken("Wed 12/2, 5:05 PM UTC")).toBe("Wed 12/2, 5:05 PM UTC")
    expect(unbroken("Sun 12/20 CST")).toBe("Sun 12/20 CST")
    expect(unbroken("2 of 3 runs passed")).toBe("2 of 3 runs passed")
    expect(unbroken("")).toBe("")
  })

  it("gives the time a clock in the zone shows, to the minute, for a cell of a workbook", () => {
    expect(wallClock("2026-12-03T14:05:59.000Z", "UTC")).toBe("2026-12-03T14:05")
    expect(wallClock("2026-12-03T14:05:59.000Z", "America/Chicago")).toBe("2026-12-03T08:05")
    expect(wallClock("2026-12-04T05:30:00.000Z", "America/Chicago")).toBe("2026-12-03T23:30")
    expect(wallClock("2026-12-03T20:00:00.000Z", "Asia/Kolkata")).toBe("2026-12-04T01:30")
    expect(wallClock("2026-12-03T06:00:00.000Z", "America/Chicago")).toBe("2026-12-03T00:00")
    expect(wallClock("yesterday", "UTC")).toBe("")
  })
})

describe("the start of a day in a time zone", () => {
  const at = (ymd: string, zone: string) => new Date(startOfDayIn(ymd, zone)).toISOString()

  it("finds midnight there, on either side of a change of the clocks", () => {
    expect(at("2026-12-01", "America/Chicago")).toBe("2026-12-01T06:00:00.000Z")
    expect(at("2026-03-08", "America/Chicago")).toBe("2026-03-08T06:00:00.000Z")
    expect(at("2026-03-09", "America/Chicago")).toBe("2026-03-09T05:00:00.000Z")
    expect(at("2026-11-01", "America/Chicago")).toBe("2026-11-01T05:00:00.000Z")
    expect(at("2026-11-02", "America/Chicago")).toBe("2026-11-02T06:00:00.000Z")
    expect(at("2026-12-01", "UTC")).toBe("2026-12-01T00:00:00.000Z")
    expect(at("2026-12-20", "Pacific/Kiritimati")).toBe("2026-12-19T10:00:00.000Z")
  })

  it("finds the first moment of a day whose clocks skip midnight", () => {
    expect(at("2026-09-06", "America/Santiago")).toBe("2026-09-06T04:00:00.000Z")
  })
})

describe("configurations", () => {
  it("shows the configuration Azure DevOps makes by the name before its time of making", () => {
    expect(configurationName("Default configuration created @ 11/20/2026 10:15:04 AM")).toBe("Default")
    expect(configurationName("Windows 11 and Edge")).toBe("Windows 11 and Edge")
    expect(configurationName(" Chrome ")).toBe("Chrome")
  })
})

describe("counts", () => {
  it("names each outcome's count, and not applicable only when some are", () => {
    expect(countsWords({ passed: 6, failed: 3, blocked: 3, notRun: 1, notApplicable: 1, total: 14 })).toBe("6 passed, 3 failed, 3 blocked, 1 not run, 1 not applicable")
    expect(countsWords({ passed: 1, failed: 0, blocked: 0, notRun: 0, notApplicable: 0, total: 1 })).toBe("1 passed, 0 failed, 0 blocked, 0 not run")
  })

  it("says less than 1% when some points make up a share that rounds down to none", () => {
    expect(percentWords(0, 0)).toBe("0%")
    expect(percentWords(0, 1)).toBe("<1%")
    expect(percentWords(99, 999)).toBe("99%")
    expect(passWords({ passed: 1, failed: 199, blocked: 0, notRun: 0, notApplicable: 0, total: 200 }, 0)).toBe("1 of 200 applicable points pass (<1%).")
    expect(passWords({ passed: 0, failed: 3, blocked: 0, notRun: 0, notApplicable: 0, total: 3 }, 0)).toBe("0 of 3 applicable points pass (0%).")
  })

  it("says the rate counts the points not run, unlike the Progress report, only when some point has not run", () => {
    const rest = { passed: 6, failed: 3, blocked: 2, notApplicable: 1 }
    expect(notRunRateWords({ ...rest, notRun: 3, total: 15 })).toBe(
      "The rate counts the 3 points not run, while the Progress report in Test Plans counts only the points that ran, so the two rates can differ.")
    expect(notRunRateWords({ ...rest, notRun: 1, total: 13 })).toBe(
      "The rate counts the 1 point not run, while the Progress report in Test Plans counts only the points that ran, so the two rates can differ.")
    expect(notRunRateWords({ ...rest, notRun: 0, total: 12 })).toBe("")
    expect(notRunRateWords({ passed: 0, failed: 0, blocked: 0, notRun: 0, notApplicable: 2, total: 2 })).toBe("")
  })

  it("splits the points not run by reason, writing a reason that opens a word in lower case and keeping a capital that opens an acronym", () => {
    expect(reasonsWords([{ reason: null, points: 3 }, { reason: "Waiting on test data", points: 9 }])).toBe("12 not run: 3 no reason recorded, 9 waiting on test data.")
    expect(reasonsWords([{ reason: "API down", points: 1 }, { reason: "iOS device on loan", points: 1 }])).toBe("2 not run: 1 API down, 1 iOS device on loan.")
    expect(reasonsWords([])).toBe("")
    expect(NO_REASON).toBe("No reason recorded")
  })

  it("picks the word for one or many", () => {
    expect(plural(1, "day")).toBe("1 day")
    expect(plural(8, "day")).toBe("8 days")
    expect(plural(0, "Bug holds", "Bugs hold")).toBe("0 Bugs hold")
  })
})
