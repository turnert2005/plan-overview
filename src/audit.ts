// The entries the page adds to the Discussion of a plan's work item when someone signs off or changes
// the exit criteria or the project's retest default. Each entry is a comment on that work item, so
// Azure DevOps keeps the account that made it and when, which the extension's own data storage does
// not. Pure: no SDK, no DOM, no clock.

import { ruleWords, type PlanSettings } from "./gonogo"
import { reviewWords } from "./review"
import type { RoundDates } from "./rounds"
import type { DecidedSignoff, Withdrawal } from "./signoff"
import { countsWords, criteriaWords, DECISION_WORDS, escapeHtml as esc, passWords } from "./words"

// The numbers of the REST client's Operation.Add, which the service took live in place of "add", and
// Operation.Test.
const PATCH_ADD = 0
const PATCH_TEST = 5

// Text a person typed, safe in HTML, with each line break kept.
const typed = (text: string) => esc(text).replace(/\r?\n/g, "<br>")

// The entry for a sign-off. It opens with what the person decided, in the words every version has
// opened with, so a reader that looks for "Test Plan Overview sign-off: Go." finds a decision to go
// ahead. Before the page asked for a decision the opening gave its own verdict on the criteria, so the
// line that opens "Decision:" marks an entry whose opening is the person's.
export function signoffEntry(s: DecidedSignoff): string {
  const note = s.note ? `<p>Note: ${typed(s.note)}</p>` : ""
  const review = s.review ? reviewWords(s.review) : ""
  return `<p><b>Test Plan Overview sign-off: ${DECISION_WORDS[s.decision]}.</b></p>` +
    `<p>${typed(s.name)} signed off as ${typed(s.role)}.</p>` +
    `<p>${passWords(s.counts, s.passPercent)} Points: ${countsWords(s.counts)}.</p>` +
    `<p>Decision: ${DECISION_WORDS[s.decision]}, with ${criteriaWords(s.criteria)}.</p>` +
    (review ? `<p>${review}</p>` : "") +
    note
}

// The entry that withdraws the author's sign-off. Its opening differs from a sign-off's, so a reader that
// looks for "Test Plan Overview sign-off: Go." never takes it for one.
export function withdrawalEntry(w: Withdrawal): string {
  return "<p><b>Test Plan Overview sign-off withdrawn.</b></p>" +
    `<p>${typed(w.name)} withdrew their sign-off.</p>` +
    `<p>Reason: ${typed(w.reason)}</p>`
}

export function criteriaEntry(settings: PlanSettings): string {
  const rules = settings.criteria.map(c => `<li>${ruleWords(c)}</li>`).join("")
  return "<p><b>Test Plan Overview exit criteria changed.</b></p>" +
    `<p>The plan is a Go when every criterion is met:</p><ul>${rules}</ul>` +
    `<p>A Bug in ${typed(settings.readyForRetest)} puts its failed or blocked cases in the retest queue.</p>`
}

// The entry that sets the project's retest default, made on the plan open when someone saves it. Its
// opening differs from every other entry's, so a reader of a plan's criteria or sign-offs passes over it.
export function retestDefaultEntry(readyForRetest: string): string {
  return "<p><b>Test Plan Overview project retest default changed.</b></p>" +
    `<p>Until a plan of this project has exit criteria on its record, a Bug in ${typed(readyForRetest)} puts its failed or blocked cases in the retest queue.</p>`
}

// The entry that records the plan's round dates, made by the plan's owner. Each round runs from its
// first to its last whole day in the owner's time zone, which the entry names, so a reader in another
// zone puts each run in the same round. An entry with no rounds clears them.
export function roundDatesEntry(dates: RoundDates): string {
  const opening = "<p><b>Test Plan Overview round dates changed.</b></p>"
  if (!dates.windows.length) return `${opening}<p>The plan's rounds have no dates.</p>`
  const rounds = dates.windows.map(w => `<li>Round ${w.round}: ${esc(w.first)} to ${esc(w.last)}.</li>`).join("")
  return `${opening}<p>Each round runs from its first to its last whole day in ${typed(dates.timeZone)}.</p><ul>${rounds}</ul>`
}

// The change that adds an entry to the work item's Discussion. Given the revision the page read, it
// first tests that the work item is still at it, so Azure DevOps refuses the change when someone else
// changed the work item meanwhile.
export function historyPatch(entry: string, rev?: number): { op: number; path: string; value: string | number }[] {
  const test = rev === undefined ? [] : [{ op: PATCH_TEST, path: "/rev", value: rev }]
  return [...test, { op: PATCH_ADD, path: "/fields/System.History", value: entry }]
}
