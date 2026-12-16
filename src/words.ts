// The words the page uses for days, times, counts and outcomes, and the escaping of every text from
// Azure DevOps or from a team. Pure: no SDK, no DOM, no clock.

import type { Counts, Outcome } from "./model"

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }
export const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, c => ESCAPES[c])

// A yyyy-mm-dd date at noon in UTC, so no time zone moves it to another day.
const noon = (ymd: string) => new Date(`${ymd}T12:00:00Z`)

// Intl may put a narrow or no-break space before AM or PM; the page uses a plain space.
const plain = (text: string) => text.replace(/[  ]/g, " ")

// Words held together on a printed page: each space a no-break space but one after a comma, so a line
// breaks inside "Wed 12/2, 5:05 PM MST" only before the hour, and never leaves a zone or "passed" alone.
export const unbroken = (text: string) => text.split(", ").map((part) => part.replace(/ /g, "\u00a0")).join(", ")

// One formatter for each locale and set of options, since making one costs far more than using it and
// a large plan shows a time on each of a thousand rows.
const formatters = new Map<string, Intl.DateTimeFormat>()
function formatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale} ${JSON.stringify(options)}`
  let made = formatters.get(key)
  if (!made) {
    made = new Intl.DateTimeFormat(locale, options)
    formatters.set(key, made)
  }
  return made
}

// "11/23" in en-US.
export function shortDate(ymd: string, locale = "en-US"): string {
  return formatter(locale, { month: "numeric", day: "numeric", timeZone: "UTC" }).format(noon(ymd))
}

// "Mon 11/23" in en-US: the day every line of the page uses.
export function dayWords(ymd: string, locale = "en-US"): string {
  const weekday = formatter(locale, { weekday: "short", timeZone: "UTC" }).format(noon(ymd))
  return `${weekday} ${shortDate(ymd, locale)}`
}

// "Mon 11/23" for one day, or "Mon 11/23 to Fri 12/11".
export function spanWords(start: string, end: string, locale = "en-US"): string {
  return start === end ? dayWords(start, locale) : `${dayWords(start, locale)} to ${dayWords(end, locale)}`
}

// What a clock in the time zone shows at a time, read as a time in UTC, so its distance from the
// time is the zone's offset then. Some engines write midnight as hour 24, so the hour wraps.
function wallTime(time: number, timeZone?: string): number {
  const parts = formatter("en-US", { timeZone, hour12: false, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(time)
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(p => p.type === type)?.value)
  return Date.UTC(part("year"), part("month") - 1, part("day"), part("hour") % 24, part("minute"), part("second"))
}

// The day a time falls on in the time zone, as yyyy-mm-dd.
export function dayIn(time: number, timeZone: string): string {
  return new Date(wallTime(time, timeZone)).toISOString().slice(0, 10)
}

// The time a day begins in the time zone, in milliseconds: midnight there, found as zoneWords finds
// noon, in two steps so a change of the clocks the day before still lands on midnight. Where the
// clocks skip midnight itself, the second step lands on the day before, and the first step holds
// the first moment of the day.
export function startOfDayIn(ymd: string, timeZone: string): number {
  const utcMidnight = new Date(`${ymd}T00:00:00Z`).getTime()
  const first = utcMidnight - (wallTime(utcMidnight, timeZone) - utcMidnight)
  const second = utcMidnight - (wallTime(first, timeZone) - first)
  return dayIn(second, timeZone) === ymd ? second : first
}

// The time a clock in the time zone shows, to the minute, as yyyy-mm-ddThh:mm, or nothing for a time
// it cannot read: the time a workbook's cell holds, since Excel keeps no time zone.
export function wallClock(iso: string, timeZone?: string): string {
  const time = new Date(iso).getTime()
  return Number.isNaN(time) ? "" : new Date(wallTime(time, timeZone)).toISOString().slice(0, 16)
}

// The short name of the time zone on a day, "CST" in en-US for America/Chicago in December, as it
// stands at noon that day, since clocks change in the night. Noon in the zone is noon in UTC less the
// zone's offset, and a second step takes the offset at that noon.
export function zoneWords(ymd: string, locale = "en-US", timeZone?: string): string {
  const utcNoon = noon(ymd).getTime()
  let time = utcNoon - (wallTime(utcNoon, timeZone) - utcNoon)
  time = utcNoon - (wallTime(time, timeZone) - time)
  return formatter(locale, { timeZone, timeZoneName: "short" }).formatToParts(time).find(p => p.type === "timeZoneName")?.value ?? ""
}

// "Sun 12/20 CST" in en-US: a day of the viewer's time zone, or of the zone given, with its name.
export function zonedDayWords(ymd: string, locale = "en-US", timeZone?: string): string {
  return [dayWords(ymd, locale), zoneWords(ymd, locale, timeZone)].filter(Boolean).join(" ")
}

// "Mon 11/23 to Fri 12/11 CST", naming the zone once, or after each end when the clocks change
// between them, as in "Mon 10/26 CDT to Fri 11/13 CST".
export function zonedSpanWords(start: string, end: string, locale = "en-US", timeZone?: string): string {
  if (start === end) return zonedDayWords(start, locale, timeZone)
  const zone = zoneWords(end, locale, timeZone)
  return zoneWords(start, locale, timeZone) === zone
    ? [spanWords(start, end, locale), zone].filter(Boolean).join(" ")
    : `${zonedDayWords(start, locale, timeZone)} to ${zonedDayWords(end, locale, timeZone)}`
}

// "Wed 12/2, 5:05 PM MST" in en-US, in the time zone given or else the viewer's, always naming the
// zone, or nothing for a time it cannot read.
export function timeWords(iso: string, locale = "en-US", timeZone?: string): string {
  const time = new Date(iso)
  if (Number.isNaN(time.getTime())) return ""
  const part = (options: Intl.DateTimeFormatOptions) => plain(formatter(locale, { ...options, timeZone }).format(time))
  return `${part({ weekday: "short" })} ${part({ month: "numeric", day: "numeric" })}, ${part({ hour: "numeric", minute: "2-digit", timeZoneName: "short" })}`
}

// The name of a configuration as the page shows it. Azure DevOps names the configuration it makes
// with a project "Default configuration created @" and the time, so the page shows the name before
// that, and the whole name on hover.
export function configurationName(raw: string): string {
  const made = /^\s*(.+?)\s+configuration created @/i.exec(raw)
  return made ? made[1] : raw.trim()
}

// "1 day" or "8 days"; the many form is given when it is not the one form with an s.
// "3 of 5 exit criteria not met", or "all 5 exit criteria met".
export function criteriaWords(c: { unmet: number; of: number }): string {
  if (c.unmet > 0) return `${c.unmet} of ${c.of} exit ${c.of === 1 ? "criterion" : "criteria"} not met`
  return c.of === 1 ? "the 1 exit criterion met" : `all ${c.of} exit criteria met`
}

export const DECISION_WORDS = { go: "Go", noGo: "No go" } as const

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

// How the page orders the Bugs a test of the plan found, as decisions 76 and 77 rule. The report says
// it in a complete sentence of its own, as decision 94 rules.
export const FOUND_ORDER_WORDS = "The Bugs a test of this plan found, open first, then ready for retest, then Closed, each by priority and then by most cases failed or blocked."

// How the page and the report count a case under a Bug, as decision 47 rules.
export const HELD_WORDS = "A case counts under each Bug the latest result of its failed or blocked point links, or under each Bug the case links by Tests or Tested By when that result links none."

export const OUTCOMES: readonly Outcome[] = ["passed", "failed", "blocked", "notRun", "notApplicable"]

export const OUTCOME_WORDS: Record<Outcome, string> = {
  passed: "Passed",
  failed: "Failed",
  blocked: "Blocked",
  notRun: "Not run",
  notApplicable: "Not applicable",
}

// "6 passed, 3 failed, 3 blocked, 1 not run", with not applicable only when some points are.
export function countsWords(counts: Counts): string {
  return OUTCOMES.filter(o => o !== "notApplicable" || counts.notApplicable > 0)
    .map(o => `${counts[o]} ${OUTCOME_WORDS[o].toLowerCase()}`)
    .join(", ")
}

// A whole percent rounded down, as "<1%" when some of the points make it up, so a share is never read
// as none.
export function percentWords(percent: number, some: number): string {
  return percent === 0 && some > 0 ? "<1%" : `${percent}%`
}

// "6 of 13 applicable points pass (46%)."
export function passWords(counts: Counts, percent: number): string {
  const applicable = counts.total - counts.notApplicable
  if (counts.total === 0) return "The plan has no test points yet."
  if (applicable === 0) return "No point of the plan applies."
  return `${counts.passed} of ${applicable} applicable ${applicable === 1 ? "point passes" : "points pass"} (${percentWords(percent, counts.passed)}).`
}

// Why the rate can differ from the Progress report in Test Plans, which leaves out the points not
// run, or nothing when every applicable point has run.
export function notRunRateWords(counts: Counts): string {
  if (counts.notRun === 0 || counts.total === counts.notApplicable) return ""
  return `The rate counts the ${plural(counts.notRun, "point")} not run, while the Progress report in Test Plans counts only the points that ran, so the two rates can differ.`
}

// What the page shows for a point not run whose case has no tag "Not run: <reason>".
export const NO_REASON = "No reason recorded"

// What a Bug's gap shows under "Fixed when" when its Acceptance Criteria hold no words.
export const NO_GAP = "No gap recorded"

// A reason inside a sentence: its first letter in lower case when a lower-case letter follows it, so a
// word such as "Waiting" reads as one while an acronym such as "API" keeps its capitals.
const inSentence = (reason: string) => (/^\p{Lu}\p{Ll}/u.test(reason) ? reason.charAt(0).toLowerCase() + reason.slice(1) : reason)

// "12 not run: 3 no reason recorded, 9 waiting on test data.", in the order of the groups given, or
// nothing when every point has run.
export function reasonsWords(groups: readonly { reason: string | null; points: number }[]): string {
  const total = groups.reduce((n, g) => n + g.points, 0)
  if (total === 0) return ""
  return `${total} not run: ${groups.map(g => `${g.points} ${inSentence(g.reason ?? NO_REASON)}`).join(", ")}.`
}
